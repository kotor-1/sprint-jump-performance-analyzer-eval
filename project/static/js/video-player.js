/**
 * video-player.js
 * 動画プレイヤーコンポーネント
 *
 * Sprint / Jump 解析画面で共有される動画再生・コマ送り機能。
 * ブラウザ側で完結し、サーバーにアップロードしない。
 */

// --- ISO BMFF（MP4/MOV）から動画トラックの平均フレームレートを推定 ---
function _vpU32(u8, o) {
    return (u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3];
}

function _vpFourcc(u8, o) {
    if (o + 4 > u8.length) return '';
    return String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
}

function _vpReadBox(u8, o, len) {
    if (o + 8 > len) return null;
    let size = _vpU32(u8, o);
    let header = 8;
    if (size === 1) {
        if (o + 16 > len) return null;
        const hi = _vpU32(u8, o + 8);
        const lo = _vpU32(u8, o + 12);
        size = hi * 0x100000000 + lo;
        header = 16;
    }
    if (size < 8) return null;
    const type = _vpFourcc(u8, o + 4);
    if (o + size > len) return null;
    return { type, start: o, body: o + header, end: o + size, size };
}

const _VP_CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'moof', 'traf', 'meta', 'iprp', 'ipco']);

function _vpFlattenBoxes(u8, bodyStart, boxEnd, out) {
    let o = bodyStart;
    const len = u8.length;
    while (o + 8 <= boxEnd) {
        const box = _vpReadBox(u8, o, len);
        if (!box) break;
        if (box.type === 'mdat' || box.type === 'free' || box.type === 'wide' || box.type === 'skip') {
            o = box.end;
            continue;
        }
        out.push(box);
        if (_VP_CONTAINERS.has(box.type)) {
            _vpFlattenBoxes(u8, box.body, box.end, out);
        }
        o = box.end;
    }
}

function _vpParseVideoFpsFromIsoBmff(u8) {
    const len = u8.length;
    const top = [];
    let o = 0;
    while (o + 8 <= len) {
        const box = _vpReadBox(u8, o, len);
        if (!box) break;
        top.push(box);
        o = box.end;
    }
    let best = null;
    for (const moov of top) {
        if (moov.type !== 'moov') continue;
        const flat = [];
        _vpFlattenBoxes(u8, moov.body, moov.end, flat);
        const trakStarts = flat.filter(b => b.type === 'trak').map(b => ({ body: b.body, end: b.end }));
        for (const { body, end } of trakStarts) {
            const trakFlat = [];
            _vpFlattenBoxes(u8, body, end, trakFlat);
            let isVideo = false;
            let timescale = 0;
            let sttsSamples = 0;
            let sttsTicks = 0;
            for (const b of trakFlat) {
                if (b.type === 'hdlr' && b.end - b.body >= 12) {
                    if (_vpFourcc(u8, b.body + 8) === 'vide') isVideo = true;
                }
                if (b.type === 'mdhd' && b.end - b.body >= 24) {
                    const ver = u8[b.body];
                    if (ver === 1 && b.end - b.body >= 36) {
                        timescale = _vpU32(u8, b.body + 20);
                    } else if (ver === 0) {
                        timescale = _vpU32(u8, b.body + 12);
                    }
                }
                if (b.type === 'stts' && b.end - b.body >= 8) {
                    const ec = _vpU32(u8, b.body + 4);
                    let off = b.body + 8;
                    for (let i = 0; i < ec && off + 8 <= b.end; i++) {
                        const sc = _vpU32(u8, off);
                        const sd = _vpU32(u8, off + 4);
                        sttsSamples += sc;
                        sttsTicks += sc * sd;
                        off += 8;
                    }
                }
            }
            if (!isVideo || timescale <= 0 || sttsSamples <= 0 || sttsTicks <= 0) continue;
            const avgDelta = sttsTicks / sttsSamples;
            if (avgDelta <= 0) continue;
            const fps = timescale / avgDelta;
            if (fps >= 1 && fps <= 600) best = fps;
        }
    }
    return best;
}

async function _vpReadFpsFromFileBytes(file) {
    const headN = Math.min(file.size, 6 * 1024 * 1024);
    const head = new Uint8Array(await file.slice(0, headN).arrayBuffer());
    let fps = _vpParseVideoFpsFromIsoBmff(head);
    if (fps) return fps;
    if (file.size > headN) {
        const tailN = Math.min(file.size, 6 * 1024 * 1024);
        const tail = new Uint8Array(await file.slice(file.size - tailN).arrayBuffer());
        fps = _vpParseVideoFpsFromIsoBmff(tail);
        if (fps) return fps;
    }
    if (file.size <= 25 * 1024 * 1024) {
        const all = new Uint8Array(await file.arrayBuffer());
        return _vpParseVideoFpsFromIsoBmff(all);
    }
    return null;
}

class VideoPlayer {
    /**
     * @param {string} containerId - 動画プレイヤーを配置するコンテナ要素のID
     */
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.error(`Container #${containerId} not found`);
            return;
        }

        this.fps = 240;
        this._fpsSource = 'default';
        this._selectedFile = null;
        this._objectUrl = null;
        this.videoLoaded = false;
        this._frameStepInterval = null;

        this._externalFrameCallback = null;
        this._externalVideoLoadCallback = null;

        this._zoom = { scale: 1, panX: 0, panY: 0 };
        this._pinch = {
            active: false, startDist: 0, startScale: 1, startPanX: 0, startPanY: 0, startMidX: 0, startMidY: 0,
        };
        this._mousePan = {
            active: false, pointerId: null, startX: 0, startY: 0, origPanX: 0, origPanY: 0,
        };
        this._loadGeneration = 0;
        this._sawMultiTouch = false;
        this._tapTracking = null;
        this._lastTap = { t: 0, x: 0, y: 0 };

        this._render();
        this._bindEvents();
        this._wireFabBar();
        this._wireDoubleTapGestures();
    }

    // =========================================
    // レンダリング
    // =========================================

    _render() {
        this.container.innerHTML = `
            <!-- ファイル選択 + fps -->
            <div class="video-top-bar">
                <div class="file-input-wrapper">
                    <input type="file" accept="video/*" id="vp-file-input">
                </div>
                <div class="fps-input-wrapper">
                    <label for="vp-fps-input">fps</label>
                    <input type="number" id="vp-fps-input" value="" placeholder="自動" min="0.001" max="1000" step="0.001">
                </div>
            </div>
            <div id="vp-fps-source" class="vp-fps-source"></div>

            <!-- fps 警告 -->
            <div id="vp-fps-warning" class="fps-warning"></div>

            <!-- 動画エリア -->
            <div class="video-player-section">
                <div class="video-container" id="vp-video-container">
                    <video id="vp-video" playsinline preload="auto"></video>
                    <div id="vp-placeholder" class="video-placeholder">
                        <span class="video-placeholder-icon material-symbols-outlined">slow_motion_video</span>
                        <span class="video-placeholder-text">動画ファイルを選択してください</span>
                    </div>
                    <button type="button" class="zoom-reset-btn hidden" id="vp-zoom-reset">1x</button>
                </div>
                <div class="vp-zoom-hint">ピンチ／ホイールでズーム · 拡大時はドラッグで移動 · 拡大なしで素早く2回タップでも切替</div>

                <!-- コントロール -->
                <div class="video-controls" id="vp-controls" style="display:none;">
                    <!-- シークバー -->
                    <div class="seek-bar-row">
                        <input type="range" id="vp-seek" min="0" max="1000" value="0" step="1">
                        <span class="time-display" id="vp-time">0:00 / 0:00</span>
                    </div>

                    <!-- ボタン行 -->
                    <div class="controls-row controls-row--wrap">
                        <!-- 再生/一時停止 -->
                        <button type="button" class="btn-icon" id="vp-play-btn" title="再生 / 一時停止"><span class="material-symbols-outlined">play_arrow</span></button>

                        <!-- コマ送り -->
                        <div class="frame-step-group frame-step-group--wide">
                            <button type="button" class="btn-frame-step btn-frame-step--sm" id="vp-prev-frame-10" title="-10フレーム">◀ -10</button>
                            <button type="button" class="btn-frame-step" id="vp-prev-frame" title="-1フレーム">◀ -1</button>
                            <button type="button" class="btn-frame-step" id="vp-next-frame" title="+1フレーム">+1 ▶</button>
                            <button type="button" class="btn-frame-step btn-frame-step--sm" id="vp-next-frame-10" title="+10フレーム">+10 ▶</button>
                        </div>

                        <!-- フレーム番号 -->
                        <span class="frame-display" id="vp-frame-display">Frame: 0</span>

                        <!-- 速度 -->
                        <div class="speed-group">
                            <button type="button" class="btn-speed" data-speed="0.25">0.25x</button>
                            <button type="button" class="btn-speed" data-speed="0.5">0.5x</button>
                            <button type="button" class="btn-speed active" data-speed="1">1x</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        this.fileInput = this.container.querySelector('#vp-file-input');
        this.fpsInput = this.container.querySelector('#vp-fps-input');
        this.fpsSourceEl = this.container.querySelector('#vp-fps-source');
        this.fpsWarning = this.container.querySelector('#vp-fps-warning');
        this.video = this.container.querySelector('#vp-video');
        this.placeholder = this.container.querySelector('#vp-placeholder');
        this.controls = this.container.querySelector('#vp-controls');
        this.seekBar = this.container.querySelector('#vp-seek');
        this.timeDisplay = this.container.querySelector('#vp-time');
        this.playBtn = this.container.querySelector('#vp-play-btn');
        this.prevFrameBtn = this.container.querySelector('#vp-prev-frame');
        this.nextFrameBtn = this.container.querySelector('#vp-next-frame');
        this.prevFrame10Btn = this.container.querySelector('#vp-prev-frame-10');
        this.nextFrame10Btn = this.container.querySelector('#vp-next-frame-10');
        this.frameDisplay = this.container.querySelector('#vp-frame-display');
        this.speedBtns = this.container.querySelectorAll('.btn-speed');
        this.videoContainer = this.container.querySelector('#vp-video-container');
        this.zoomResetBtn = this.container.querySelector('#vp-zoom-reset');
    }

    // =========================================
    // イベントバインド
    // =========================================

    _bindEvents() {
        this.fileInput.addEventListener('change', (e) => this._onFileSelected(e));
        this.fpsInput.addEventListener('input', () => this._onFpsChangedManual());

        this.playBtn.addEventListener('click', () => this._togglePlay());

        this.prevFrameBtn.addEventListener('click', () => this._stepFrame(-1));
        this.nextFrameBtn.addEventListener('click', () => this._stepFrame(1));
        this.prevFrame10Btn.addEventListener('click', () => this._stepFrame(-10));
        this.nextFrame10Btn.addEventListener('click', () => this._stepFrame(10));

        this._setupLongPress(this.prevFrameBtn, () => this._stepFrame(-1));
        this._setupLongPress(this.nextFrameBtn, () => this._stepFrame(1));
        this._setupLongPress(this.prevFrame10Btn, () => this._stepFrame(-10));
        this._setupLongPress(this.nextFrame10Btn, () => this._stepFrame(10));

        this.seekBar.addEventListener('input', () => this._onSeek());

        this.speedBtns.forEach(btn => {
            btn.addEventListener('click', () => this._onSpeedChange(btn));
        });

        this.video.addEventListener('loadedmetadata', () => { void this._onVideoLoaded(); });
        this.video.addEventListener('timeupdate', () => this._updateUI());
        this.video.addEventListener('play', () => { this.playBtn.innerHTML = '<span class="material-symbols-outlined">pause</span>'; });
        this.video.addEventListener('pause', () => { this.playBtn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span>'; });

        this.videoContainer.addEventListener('touchstart', (e) => this._onPinchStart(e), { passive: false });
        this.videoContainer.addEventListener('touchmove', (e) => this._onPinchMove(e), { passive: false });
        this.videoContainer.addEventListener('touchend', (e) => this._onPinchEnd(e));
        this.videoContainer.addEventListener('touchcancel', (e) => this._onPinchEnd(e));
        this.zoomResetBtn.addEventListener('click', () => this._resetZoom());

        this.videoContainer.addEventListener('wheel', (e) => this._onWheelZoom(e), { passive: false });

        this.videoContainer.addEventListener('touchmove', (e) => {
            if (this._tapTracking && e.touches.length === 1) {
                const t = e.touches[0];
                const dx = t.clientX - this._tapTracking.x0;
                const dy = t.clientY - this._tapTracking.y0;
                if (dx * dx + dy * dy > 100) this._tapTracking.moved = true;
            }
        }, { passive: true });

        this.video.addEventListener('pointerdown', (e) => this._onVideoPointerDown(e));
        window.addEventListener('pointermove', (e) => this._onVideoPointerMove(e));
        window.addEventListener('pointerup', (e) => this._onVideoPointerUp(e));
        window.addEventListener('pointercancel', (e) => this._onVideoPointerUp(e));
    }

    // =========================================
    // ファイル・fps 処理
    // =========================================

    _onFileSelected(e) {
        const file = e.target.files[0];
        if (!file) return;

        this._loadGeneration += 1;

        if (this._objectUrl) {
            URL.revokeObjectURL(this._objectUrl);
            this._objectUrl = null;
        }
        this._selectedFile = file;
        this._objectUrl = URL.createObjectURL(file);
        this.video.src = this._objectUrl;
        this._resetZoom();
        this.video.load();
    }

    async _onVideoLoaded() {
        const loadGen = this._loadGeneration;

        this.videoLoaded = true;
        this.placeholder.style.display = 'none';
        this.controls.style.display = '';
        this.video.style.display = 'block';

        this.seekBar.max = Math.floor(this.video.duration * 1000);

        const fab = document.getElementById('vp-fab-bar');
        if (fab) fab.classList.remove('hidden');

        this._updateUI();
        await this._detectAndApplyFps(loadGen);

        if (loadGen !== this._loadGeneration) return;

        if (this._externalVideoLoadCallback) {
            this._externalVideoLoadCallback();
        }
    }

    _formatFpsInputValue(fps) {
        const rounded = Math.round(fps * 10000) / 10000;
        let s = String(rounded);
        if (s.includes('e')) s = fps.toFixed(6);
        return s;
    }

    async _detectAndApplyFps(expectedGen) {
        let detected = null;
        let sourceKey = 'default';

        if (this._selectedFile) {
            try {
                detected = await _vpReadFpsFromFileBytes(this._selectedFile);
                if (detected) sourceKey = 'metadata';
            } catch (_) {
                detected = null;
            }
        }

        if (detected == null) {
            detected = await this._estimateFpsFromPlaybackQuality();
            if (detected) sourceKey = 'decode';
        }

        if (detected == null) {
            detected = 240;
            sourceKey = 'fallback';
        }

        if (expectedGen !== this._loadGeneration) return;

        this.fps = detected;
        this._fpsSource = sourceKey;
        this.fpsInput.value = this._formatFpsInputValue(detected);
        this._setFpsSourceLabel(sourceKey);
        this._updateFpsWarning();
        this._updateFrameDisplay();
    }

    _setFpsSourceLabel(sourceKey) {
        const labels = {
            metadata: '動画メタデータ（stts / timescale）から取得',
            decode: '再生時のデコード情報から推定（参考値）',
            fallback: 'メタデータを取得できませんでした（240 を仮定。必要なら修正してください）',
            default: '',
            manual: '手動で変更済み',
        };
        this.fpsSourceEl.textContent = labels[sourceKey] || '';
    }

    async _estimateFpsFromPlaybackQuality() {
        const v = this.video;
        if (!v.getVideoPlaybackQuality) return null;

        const wasMuted = v.muted;
        v.muted = true;
        v.pause();

        try {
            const q0 = v.getVideoPlaybackQuality();
            const f0 = q0.totalVideoFrames || 0;
            const t0 = v.currentTime;
            try {
                await v.play();
            } catch (_) {
                return null;
            }
            await new Promise(r => setTimeout(r, 220));
            v.pause();
            const q1 = v.getVideoPlaybackQuality();
            const frames = (q1.totalVideoFrames || 0) - f0;
            const dt = v.currentTime - t0;
            v.muted = wasMuted;
            if (dt > 0.04 && frames >= 4) {
                const fps = frames / dt;
                if (fps >= 1 && fps <= 600) return fps;
            }
        } catch (_) {
            v.muted = wasMuted;
        }
        return null;
    }

    _onFpsChangedManual() {
        this._fpsSource = 'manual';
        this._setFpsSourceLabel('manual');
        this._applyFpsFromInput();
    }

    _applyFpsFromInput() {
        const val = parseFloat(this.fpsInput.value);
        if (Number.isFinite(val) && val > 0) {
            this.fps = val;
        }
        this._updateFpsWarning();
        this._updateFrameDisplay();
    }

    _updateFpsWarning() {
        const fps = this.fps;
        this.fpsWarning.className = 'fps-warning';

        if (fps <= 30) {
            this.fpsWarning.textContent = '⚠️ CT測定に適さないフレームレートです';
            this.fpsWarning.classList.add('fps-warning--red');
        } else if (fps < 120) {
            this.fpsWarning.textContent = '⚠️ 精度が低下する可能性があります';
            this.fpsWarning.classList.add('fps-warning--yellow');
        } else {
            this.fpsWarning.textContent = '';
        }
    }

    // =========================================
    // 再生・コマ送り
    // =========================================

    _togglePlay() {
        if (!this.videoLoaded) return;
        if (this.video.paused) {
            this.video.play();
        } else {
            this.video.pause();
        }
    }

    _stepFrame(deltaFrames) {
        if (!this.videoLoaded) return;
        this.video.pause();

        const frameDuration = 1 / this.fps;
        let newTime = this.video.currentTime + deltaFrames * frameDuration;
        newTime = Math.max(0, Math.min(newTime, this.video.duration));
        this.video.currentTime = newTime;

        this._updateUI();
    }

    _setupLongPress(button, action) {
        let interval = null;
        let timeout = null;

        const start = (e) => {
            e.preventDefault();
            timeout = setTimeout(() => {
                interval = setInterval(action, 80);
            }, 400);
        };

        const stop = () => {
            clearTimeout(timeout);
            clearInterval(interval);
            timeout = null;
            interval = null;
        };

        button.addEventListener('pointerdown', start);
        button.addEventListener('pointerup', stop);
        button.addEventListener('pointerleave', stop);
        button.addEventListener('pointercancel', stop);
    }

    // =========================================
    // シーク・速度
    // =========================================

    _onSeek() {
        if (!this.videoLoaded) return;
        const time = parseInt(this.seekBar.value, 10) / 1000;
        this.video.currentTime = time;
        this._updateUI();
    }

    _onSpeedChange(btn) {
        const speed = parseFloat(btn.dataset.speed);
        this.video.playbackRate = speed;

        this.speedBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    }

    // =========================================
    // UI更新
    // =========================================

    _updateUI() {
        if (!this.videoLoaded) return;

        this.seekBar.value = Math.floor(this.video.currentTime * 1000);

        this.timeDisplay.textContent =
            `${this._formatTime(this.video.currentTime)} / ${this._formatTime(this.video.duration)}`;

        this._updateFrameDisplay();
    }

    _updateFrameDisplay() {
        if (!this.videoLoaded) return;
        const frame = this.getCurrentFrame();
        this.frameDisplay.textContent = `Frame: ${frame}`;
        const fabFrame = document.getElementById('vp-fab-frame');
        if (fabFrame) fabFrame.textContent = `F ${frame}`;

        if (this._externalFrameCallback) {
            this._externalFrameCallback(frame);
        }
    }

    _formatTime(sec) {
        if (!isFinite(sec)) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    }

    // =========================================
    // ホイールズーム・マウスパン
    // =========================================

    _onWheelZoom(e) {
        if (!this.videoLoaded) return;
        e.preventDefault();

        const oldScale = this._zoom.scale;
        const scrollDelta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
        const factor = Math.exp(-scrollDelta * 0.0012);
        const newScale = Math.max(1, Math.min(5, oldScale * factor));
        if (Math.abs(newScale - oldScale) < 1e-4) return;
        this._applyZoomScaleAtPoint(newScale, e.clientX, e.clientY);
    }

    /**
     * 画面座標を基準にスケールを変更（ホイール／ダブルタップ共通）
     */
    _applyZoomScaleAtPoint(newScale, clientX, clientY) {
        if (!this.videoLoaded) return;
        const rect = this.videoContainer.getBoundingClientRect();
        const mx = clientX - rect.left;
        const my = clientY - rect.top;
        const cx = rect.width / 2;
        const cy = rect.height / 2;

        const oldScale = this._zoom.scale;
        const clamped = Math.max(1, Math.min(5, newScale));
        if (Math.abs(clamped - oldScale) < 1e-4) return;

        const k = clamped / oldScale;
        this._zoom.scale = clamped;
        this._zoom.panX = k * this._zoom.panX + (1 - k) * (mx - cx);
        this._zoom.panY = k * this._zoom.panY + (1 - k) * (my - cy);
        this._clampPan();
        this._applyZoom();
    }

    _onVideoPointerDown(e) {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        if (this._zoom.scale <= 1.02) return;
        this._mousePan.active = true;
        this._mousePan.pointerId = e.pointerId;
        this._mousePan.startX = e.clientX;
        this._mousePan.startY = e.clientY;
        this._mousePan.origPanX = this._zoom.panX;
        this._mousePan.origPanY = this._zoom.panY;
        this.video.style.cursor = 'grabbing';
        try {
            this.video.setPointerCapture(e.pointerId);
        } catch (_) { /* noop */ }
    }

    _onVideoPointerMove(e) {
        if (!this._mousePan.active || e.pointerId !== this._mousePan.pointerId) return;
        const dx = e.clientX - this._mousePan.startX;
        const dy = e.clientY - this._mousePan.startY;
        this._zoom.panX = this._mousePan.origPanX + dx;
        this._zoom.panY = this._mousePan.origPanY + dy;
        this._clampPan();
        this._applyZoom();
    }

    _onVideoPointerUp(e) {
        if (!this._mousePan.active || e.pointerId !== this._mousePan.pointerId) return;
        this._mousePan.active = false;
        this._mousePan.pointerId = null;
        this.video.style.cursor = this._zoom.scale > 1.02 ? 'grab' : '';
        try {
            this.video.releasePointerCapture(e.pointerId);
        } catch (_) { /* noop */ }
    }

    // =========================================
    // ピンチズーム（動画のみ）
    // =========================================

    _onPinchStart(e) {
        if (e.touches.length >= 2) {
            this._sawMultiTouch = true;
            this._tapTracking = null;
        } else if (e.touches.length === 1 && !this._sawMultiTouch) {
            const t = e.touches[0];
            this._tapTracking = { x0: t.clientX, y0: t.clientY, moved: false };
        }
        if (e.touches.length === 2) {
            e.preventDefault();
            this._pinch.active = true;
            this._pinch.startDist = this._getTouchDist(e.touches);
            this._pinch.startScale = this._zoom.scale;
            this._pinch.startPanX = this._zoom.panX;
            this._pinch.startPanY = this._zoom.panY;
            const rect = this.videoContainer.getBoundingClientRect();
            this._pinch.startMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
            this._pinch.startMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
        } else if (e.touches.length === 1 && this._zoom.scale > 1.05) {
            e.preventDefault();
            this._pinch.panStartX = e.touches[0].clientX;
            this._pinch.panStartY = e.touches[0].clientY;
            this._pinch.panOrigX = this._zoom.panX;
            this._pinch.panOrigY = this._zoom.panY;
            this._pinch.panning = true;
        }
    }

    _onPinchMove(e) {
        if (e.touches.length === 2 && this._pinch.active) {
            e.preventDefault();
            const dist = this._getTouchDist(e.touches);
            const ratio = dist / this._pinch.startDist;
            let newScale = this._pinch.startScale * ratio;
            newScale = Math.max(1, Math.min(newScale, 5));

            const rect = this.videoContainer.getBoundingClientRect();
            const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
            const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;

            const panX = this._pinch.startPanX + (midX - this._pinch.startMidX);
            const panY = this._pinch.startPanY + (midY - this._pinch.startMidY);

            this._zoom.scale = newScale;
            this._zoom.panX = panX;
            this._zoom.panY = panY;
            this._clampPan();
            this._applyZoom();
        } else if (e.touches.length === 1 && this._pinch.panning) {
            e.preventDefault();
            const dx = e.touches[0].clientX - this._pinch.panStartX;
            const dy = e.touches[0].clientY - this._pinch.panStartY;
            this._zoom.panX = this._pinch.panOrigX + dx;
            this._zoom.panY = this._pinch.panOrigY + dy;
            this._clampPan();
            this._applyZoom();
        }
    }

    _onPinchEnd(e) {
        if (e.touches.length < 2) {
            this._pinch.active = false;
        }
        if (e.touches.length === 0) {
            this._pinch.panning = false;
            if (this._zoom.scale < 1.05) {
                this._resetZoom();
            }
            if (this._sawMultiTouch) {
                this._sawMultiTouch = false;
                this._tapTracking = null;
            }
        }
    }

    _getTouchDist(touches) {
        const dx = touches[0].clientX - touches[1].clientX;
        const dy = touches[0].clientY - touches[1].clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    _clampPan() {
        const s = this._zoom.scale;
        const rect = this.videoContainer.getBoundingClientRect();
        const maxPanX = (rect.width * (s - 1)) / 2;
        const maxPanY = (rect.height * (s - 1)) / 2;
        this._zoom.panX = Math.max(-maxPanX, Math.min(maxPanX, this._zoom.panX));
        this._zoom.panY = Math.max(-maxPanY, Math.min(maxPanY, this._zoom.panY));
    }

    _applyZoom() {
        const { scale, panX, panY } = this._zoom;
        this.video.style.transform = `scale(${scale}) translate(${panX / scale}px, ${panY / scale}px)`;

        if (scale > 1.05) {
            this.zoomResetBtn.classList.remove('hidden');
            this.zoomResetBtn.textContent = `${scale.toFixed(1)}x`;
            if (!this._mousePan.active) this.video.style.cursor = 'grab';
        } else {
            this.zoomResetBtn.classList.add('hidden');
            this.video.style.cursor = '';
        }
        this._syncGestureTouchAction();
    }

    _syncGestureTouchAction() {
        if (!this.videoContainer) return;
        this.videoContainer.classList.toggle('video-container--gesture-lock', this._zoom.scale > 1.05);
    }

    _resetZoom() {
        this._zoom = { scale: 1, panX: 0, panY: 0 };
        this.video.style.transform = '';
        this.video.style.cursor = '';
        this.zoomResetBtn.classList.add('hidden');
        this._syncGestureTouchAction();
    }

    // =========================================
    // 外部連携API
    // =========================================

    /**
     * 外部のコマ送りボタンをバインドする（±10 は任意）
     */
    setupExternalStepButtons(prevBtn, nextBtn, prev10Btn, next10Btn) {
        prevBtn.addEventListener('click', () => this._stepFrame(-1));
        nextBtn.addEventListener('click', () => this._stepFrame(1));
        this._setupLongPress(prevBtn, () => this._stepFrame(-1));
        this._setupLongPress(nextBtn, () => this._stepFrame(1));
        if (prev10Btn) {
            prev10Btn.addEventListener('click', () => this._stepFrame(-10));
            this._setupLongPress(prev10Btn, () => this._stepFrame(-10));
        }
        if (next10Btn) {
            next10Btn.addEventListener('click', () => this._stepFrame(10));
            this._setupLongPress(next10Btn, () => this._stepFrame(10));
        }
    }

    _wireFabBar() {
        const fab = document.getElementById('vp-fab-bar');
        if (!fab) return;
        const p10 = fab.querySelector('#vp-fab-prev10');
        const p1 = fab.querySelector('#vp-fab-prev');
        const n1 = fab.querySelector('#vp-fab-next');
        const n10 = fab.querySelector('#vp-fab-next10');
        if (!p1 || !n1) return;
        this.setupExternalStepButtons(p1, n1, p10 || null, n10 || null);
    }

    _wireDoubleTapGestures() {
        this.videoContainer.addEventListener('touchend', (e) => {
            if (e.touches.length > 0) return;
            if (this._sawMultiTouch) {
                this._tapTracking = null;
                return;
            }
            if (!this._tapTracking || this._tapTracking.moved || !this.videoLoaded) {
                this._tapTracking = null;
                return;
            }
            const t = e.changedTouches[0];
            const now = Date.now();
            if (now - this._lastTap.t < 320
                && Math.hypot(t.clientX - this._lastTap.x, t.clientY - this._lastTap.y) < 50) {
                e.preventDefault();
                if (this._zoom.scale > 1.08) {
                    this._resetZoom();
                } else {
                    this._applyZoomScaleAtPoint(2, t.clientX, t.clientY);
                }
                this._lastTap = { t: 0, x: 0, y: 0 };
            } else {
                this._lastTap = { t: now, x: t.clientX, y: t.clientY };
            }
            this._tapTracking = null;
        }, { passive: false });
    }

    onFrameUpdate(callback) {
        this._externalFrameCallback = callback;
    }

    onVideoLoad(callback) {
        this._externalVideoLoadCallback = callback;
    }

    // =========================================
    // 公開API
    // =========================================

    /**
     * 現在のフレーム番号を返す（0始まり）
     * @returns {number}
     */
    getCurrentFrame() {
        if (!this.videoLoaded) return 0;
        return Math.round(this.video.currentTime * this.fps);
    }

    /**
     * 現在のfps値を返す（小数可）
     * @returns {number}
     */
    getFps() {
        return this.fps;
    }

    isLoaded() {
        return this.videoLoaded;
    }
}
