/**
 * sprint.js
 * Sprint解析ロジック + S〜G評価システム（日本基準・男女別）
 * 速度閾値・推奨TR・年代係数（maxspeed 含む）は eval_dev_reference_v3.xlsx に準拠。
 *
 * 評価設計の根拠:
 *   C ランク ≒ 100m換算 男子11秒台 / 女子12秒台（小学生トップクラス相当）
 *   10m区間タイムは100mスプリットデータから推定
 */

function _sprintRegFeedback() {
    try {
        if (navigator.vibrate) navigator.vibrate(10);
    } catch (_) { /* noop */ }
}

// =========================================
// 評価基準テーブル（mode × gender）
// =========================================

const RATING_CRITERIA = {
    start: {
        male: {
            label: 'スタート 10m（加速区間）/ 男子',
            speed: [
                { grade: 'S', min: 5.88, label: '日本トップ', desc: '≥5.88 m/s（≤1.70s）' },
                { grade: 'A', min: 5.56, label: '実業団・大学トップ', desc: '5.56–5.87 m/s（1.70–1.80s）' },
                { grade: 'B', min: 5.26, label: '大学・高校トップ', desc: '5.26–5.55 m/s（1.80–1.90s）' },
                { grade: 'C', min: 4.55, label: '中学・小学トップ', desc: '4.55–5.25 m/s（1.90–2.20s）' },
                { grade: 'D', min: 4.00, label: '中学上位', desc: '4.00–4.54 m/s（2.20–2.50s）' },
                { grade: 'E', min: 3.57, label: '一般', desc: '3.57–3.99 m/s（2.50–2.80s）' },
                { grade: 'F', min: 3.23, label: '初級', desc: '3.23–3.56 m/s（2.80–3.10s）' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<3.23 m/s（>3.10s）' },
            ],
            ct: [
                { grade: 'S', max: 0.120, desc: '≤0.120s' },
                { grade: 'A', max: 0.135, desc: '0.121–0.135s' },
                { grade: 'B', max: 0.150, desc: '0.136–0.150s' },
                { grade: 'C', max: 0.170, desc: '0.151–0.170s' },
                { grade: 'D', max: 0.190, desc: '0.171–0.190s' },
                { grade: 'E', max: 0.210, desc: '0.191–0.210s' },
                { grade: 'F', max: 0.235, desc: '0.211–0.235s' },
                { grade: 'G', max: Infinity, desc: '>0.235s' },
            ],
        },
        female: {
            label: 'スタート 10m（加速区間）/ 女子',
            speed: [
                { grade: 'S', min: 5.41, label: '日本トップ', desc: '≥5.41 m/s（≤1.85s）' },
                { grade: 'A', min: 5.10, label: '実業団・大学トップ', desc: '5.10–5.40 m/s（1.85–1.96s）' },
                { grade: 'B', min: 4.76, label: '大学・高校トップ', desc: '4.76–5.09 m/s（1.96–2.10s）' },
                { grade: 'C', min: 4.17, label: '中学・小学トップ', desc: '4.17–4.75 m/s（2.10–2.40s）' },
                { grade: 'D', min: 3.70, label: '中学上位', desc: '3.70–4.16 m/s（2.40–2.70s）' },
                { grade: 'E', min: 3.33, label: '一般', desc: '3.33–3.69 m/s（2.70–3.00s）' },
                { grade: 'F', min: 3.03, label: '初級', desc: '3.03–3.32 m/s（3.00–3.30s）' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<3.03 m/s（>3.30s）' },
            ],
            ct: [
                { grade: 'S', max: 0.130, desc: '≤0.130s' },
                { grade: 'A', max: 0.145, desc: '0.131–0.145s' },
                { grade: 'B', max: 0.165, desc: '0.146–0.165s' },
                { grade: 'C', max: 0.185, desc: '0.166–0.185s' },
                { grade: 'D', max: 0.205, desc: '0.186–0.205s' },
                { grade: 'E', max: 0.225, desc: '0.206–0.225s' },
                { grade: 'F', max: 0.250, desc: '0.226–0.250s' },
                { grade: 'G', max: Infinity, desc: '>0.250s' },
            ],
        },
    },
    maxspeed: {
        male: {
            label: '最高速度 10m（トップスピード区間）/ 男子',
            speed: [
                { grade: 'S', min: 11.49, label: '日本トップ', desc: '≥11.49 m/s（≤0.87s）' },
                { grade: 'A', min: 10.99, label: '実業団・大学トップ', desc: '10.99–11.48 m/s（0.87–0.91s）' },
                { grade: 'B', min: 10.42, label: '大学・高校トップ', desc: '10.42–10.98 m/s（0.91–0.96s）' },
                { grade: 'C', min: 9.35, label: '中学・小学トップ', desc: '9.35–10.41 m/s（0.96–1.07s）' },
                { grade: 'D', min: 8.47, label: '中学上位', desc: '8.47–9.34 m/s（1.07–1.18s）' },
                { grade: 'E', min: 7.69, label: '一般', desc: '7.69–8.46 m/s（1.18–1.30s）' },
                { grade: 'F', min: 7.04, label: '初級', desc: '7.04–7.68 m/s（1.30–1.42s）' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<7.04 m/s（>1.42s）' },
            ],
            ct: [
                { grade: 'S', max: 0.080, desc: '≤0.080s' },
                { grade: 'A', max: 0.088, desc: '0.081–0.088s' },
                { grade: 'B', max: 0.095, desc: '0.089–0.095s' },
                { grade: 'C', max: 0.108, desc: '0.096–0.108s' },
                { grade: 'D', max: 0.120, desc: '0.109–0.120s' },
                { grade: 'E', max: 0.135, desc: '0.121–0.135s' },
                { grade: 'F', max: 0.150, desc: '0.136–0.150s' },
                { grade: 'G', max: Infinity, desc: '>0.150s' },
            ],
        },
        female: {
            label: '最高速度 10m（トップスピード区間）/ 女子',
            speed: [
                { grade: 'S', min: 10.42, label: '日本トップ', desc: '≥10.42 m/s（≤0.96s）' },
                { grade: 'A', min: 9.90, label: '実業団・大学トップ', desc: '9.90–10.41 m/s（0.96–1.01s）' },
                { grade: 'B', min: 9.44, label: '大学・高校トップ', desc: '9.44–9.89 m/s（1.01–1.06s）' },
                { grade: 'C', min: 8.40, label: '中学・小学トップ', desc: '8.40–9.43 m/s（1.06–1.19s）' },
                { grade: 'D', min: 7.63, label: '中学上位', desc: '7.63–8.39 m/s（1.19–1.31s）' },
                { grade: 'E', min: 6.99, label: '一般', desc: '6.99–7.62 m/s（1.31–1.43s）' },
                { grade: 'F', min: 6.41, label: '初級', desc: '6.41–6.98 m/s（1.43–1.56s）' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<6.41 m/s（>1.56s）' },
            ],
            ct: [
                { grade: 'S', max: 0.085, desc: '≤0.085s' },
                { grade: 'A', max: 0.095, desc: '0.086–0.095s' },
                { grade: 'B', max: 0.105, desc: '0.096–0.105s' },
                { grade: 'C', max: 0.118, desc: '0.106–0.118s' },
                { grade: 'D', max: 0.130, desc: '0.119–0.130s' },
                { grade: 'E', max: 0.145, desc: '0.131–0.145s' },
                { grade: 'F', max: 0.160, desc: '0.146–0.160s' },
                { grade: 'G', max: Infinity, desc: '>0.160s' },
            ],
        },
    },
};

const GRADE_COLORS = {
    S: { bg: 'linear-gradient(135deg, #FFD700, #FFA500)', text: '#000', glow: 'rgba(255, 215, 0, 0.4)' },
    A: { bg: 'linear-gradient(135deg, #FF4444, #CC0000)', text: '#fff', glow: 'rgba(255, 68, 68, 0.4)' },
    B: { bg: 'linear-gradient(135deg, #FF8C00, #E67300)', text: '#fff', glow: 'rgba(255, 140, 0, 0.4)' },
    C: { bg: 'linear-gradient(135deg, #FFD700, #CCB000)', text: '#000', glow: 'rgba(255, 215, 0, 0.3)' },
    D: { bg: 'linear-gradient(135deg, #4CAF50, #388E3C)', text: '#fff', glow: 'rgba(76, 175, 80, 0.3)' },
    E: { bg: 'linear-gradient(135deg, #2196F3, #1565C0)', text: '#fff', glow: 'rgba(33, 150, 243, 0.3)' },
    F: { bg: 'linear-gradient(135deg, #9E9E9E, #616161)', text: '#fff', glow: 'rgba(158, 158, 158, 0.3)' },
    G: { bg: 'linear-gradient(135deg, #607D8B, #455A64)', text: '#fff', glow: 'rgba(96, 125, 139, 0.3)' },
};

const GENDER_LABELS = { male: '男子', female: '女子' };

/** 年代補正（eval_dev_reference_v2.xlsx 03_年代係数。maxspeed は start10m と同係数） */
const AGE_COEFFICIENTS = {
  小学生: { start10m: 0.72, maxspeed: 0.72, cmj: 0.68, cmj_arm: 0.68, cmj_diff: 0.70, rj: 0.62, rj_single: 0.62 },
  中学生: { start10m: 0.88, maxspeed: 0.88, cmj: 0.84, cmj_arm: 0.84, cmj_diff: 0.86, rj: 0.80, rj_single: 0.80 },
  高校生: { start10m: 1.00, maxspeed: 1.00, cmj: 1.00, cmj_arm: 1.00, cmj_diff: 1.00, rj: 1.00, rj_single: 1.00 },
};

/** 評価→トレーニング負荷（eval_dev_reference_v3.xlsx 【2】） */
const GRADE_LOAD_LEVEL = {
    S: '上級', A: '上級', B: '上級',
    C: '中級', D: '中級',
    E: '基礎', F: '基礎', G: '基礎',
};

const PARENT_CATEGORY_COLORS = {
    core: { color: '#57b0ff', bg: 'rgba(87,176,255,0.12)', border: 'rgba(87,176,255,0.3)' },
    maxspeed: { color: '#f85149', bg: 'rgba(248,81,73,0.12)', border: 'rgba(248,81,73,0.3)' },
    accel: { color: '#FF8C00', bg: 'rgba(255,140,0,0.12)', border: 'rgba(255,140,0,0.3)' },
    injury: { color: '#4ade80', bg: 'rgba(74,222,128,0.12)', border: 'rgba(74,222,128,0.3)' },
    cod: { color: '#a78bfa', bg: 'rgba(167,139,250,0.12)', border: 'rgba(167,139,250,0.3)' },
    movement: { color: '#FF69B4', bg: 'rgba(255,105,180,0.12)', border: 'rgba(255,105,180,0.3)' },
};

/** 中カテゴリ（eval_dev_reference_v3.xlsx 【1】【4】） */
const TRAINING_SUBCATEGORIES = {
    core_twist: { parent: 'core', parentLabel: '体幹', label: 'ねじれ' },
    core_posture: { parent: 'core', parentLabel: '体幹', label: '姿勢維持' },
    core_lateral: { parent: 'core', parentLabel: '体幹', label: '横ブレ' },
    max_rotation: { parent: 'maxspeed', parentLabel: '最高速度', label: '回転' },
    max_propulsion: { parent: 'maxspeed', parentLabel: '最高速度', label: '推進' },
    max_armswing: { parent: 'maxspeed', parentLabel: '最高速度', label: '腕振り' },
    accel_start: { parent: 'accel', parentLabel: '初速', label: 'スタート' },
    accel_power: { parent: 'accel', parentLabel: '初速', label: '力発揮' },
    injury_hip: { parent: 'injury', parentLabel: '怪我予防', label: '股関節' },
    injury_shoulder: { parent: 'injury', parentLabel: '怪我予防', label: '肩' },
    injury_lumbar: { parent: 'injury', parentLabel: '怪我予防', label: '腰' },
    injury_knee: { parent: 'injury', parentLabel: '怪我予防', label: '膝' },
    injury_foot: { parent: 'injury', parentLabel: '怪我予防', label: '足' },
    cod_cutting: { parent: 'cod', parentLabel: '方向転換', label: '切り返し' },
    cod_decel: { parent: 'cod', parentLabel: '方向転換', label: '減速' },
    movement_rom: { parent: 'movement', parentLabel: '身体操作', label: '可動域' },
    movement_coord: { parent: 'movement', parentLabel: '身体操作', label: '連動' },
};

const SPRINT_TRAINING = {
    start: {
        S: ['max_propulsion', 'cod_cutting', 'cod_decel'],
        A: ['max_propulsion', 'cod_cutting', 'cod_decel'],
        B: ['accel_start', 'max_propulsion', 'cod_cutting'],
        C: ['accel_start', 'core_posture', 'max_propulsion'],
        D: ['accel_start', 'core_posture', 'movement_rom'],
        E: ['core_posture', 'movement_rom', 'accel_start'],
        F: ['core_posture', 'movement_rom', 'injury_hip'],
        G: ['core_posture', 'injury_hip', 'movement_rom'],
    },
    maxspeed: {
        S: ['max_propulsion', 'cod_cutting', 'cod_decel'],
        A: ['max_propulsion', 'cod_cutting', 'cod_decel'],
        B: ['max_propulsion', 'accel_power', 'cod_cutting'],
        C: ['max_propulsion', 'core_posture', 'accel_power'],
        D: ['max_propulsion', 'core_posture', 'movement_rom'],
        E: ['core_posture', 'max_propulsion', 'movement_rom'],
        F: ['core_posture', 'movement_rom', 'injury_hip'],
        G: ['core_posture', 'injury_hip', 'movement_rom'],
    },
};

// =========================================
// ヘルプテキスト（指標解説）
// =========================================

const SPRINT_HELP = {
    speed: {
        title: '区間速度（Speed）',
        body: '設定した区間（Start→End）を走った<b>平均速度</b>です。<br><br><b>計算方法</b>：距離 ÷ タイム<br><br>数値が大きいほど速いことを意味します。<br>例えば 10 m/s は100mを10秒で走る速さに相当します。<br><br><b>目安</b>：小学生トップクラスで7〜8 m/s（最高速度区間）',
    },
    time: {
        title: '区間タイム（Time）',
        body: 'Start地点からEnd地点を通過するまでにかかった<b>時間</b>です。<br><br>フレーム数と fps（1秒あたりのコマ数）から正確に計算されます。<br><br>同じ距離でタイムが短い ＝ 速いことを意味します。',
    },
    ctMean: {
        title: '接地時間（CT：Contact Time）',
        body: '足が地面に接触している時間の<b>平均値</b>です。<br><br><b>着地 → 離地</b>の間の時間を各歩で計測し、平均しています。<br><br><span class="help-label help-good">短いほど良い</span> 地面からの反発を効率よく使えている証拠です。<br><br><b>目安</b>：<br>・最高速度区間：トップスプリンター 0.08〜0.10秒<br>・加速区間：0.12〜0.17秒程度',
    },
    ctSd: {
        title: 'CTのばらつき（CT SD：標準偏差）',
        body: '各歩の接地時間がどれくらい<b>ばらついている</b>かを示す指標です。<br><br><span class="help-label help-good">0に近いほど良い</span> 安定したリズムで走れていることを意味します。<br><br>値が大きい場合、走りのリズムが乱れている可能性があります。フォームの改善や体幹トレーニングが効果的です。',
    },
    ctMin: {
        title: 'CT最小値',
        body: '計測した全歩数の中で<b>最も短い接地時間</b>です。<br><br>最小値と最大値の差が小さいほど、安定した走りと言えます。<br><br>最小値はその選手の「ベストな接地」を表しています。',
    },
    ctMax: {
        title: 'CT最大値',
        body: '計測した全歩数の中で<b>最も長い接地時間</b>です。<br><br>最大値が極端に大きい歩がある場合、その歩でバランスを崩したり、ブレーキがかかっている可能性があります。',
    },
    stepCount: {
        title: '歩数（Step Count）',
        body: '区間内で計測した<b>歩数</b>です。<br><br>同じ距離を少ない歩数で走れる ＝ <b>ストライド（歩幅）が大きい</b>ことを意味します。<br><br>ただし歩幅を大きくしすぎるとブレーキがかかるため、<b>ピッチ（歩数）とのバランス</b>が重要です。',
    },
    ft: {
        title: '飛行時間（FT：Flight Time）',
        body: '足が地面から離れてから<b>次の着地まで空中にいる時間</b>です。<br><br>飛行時間が長い ＝ ストライド（歩幅）が大きい傾向がありますが、長すぎると地面への力の伝達が遅れます。<br><br><b>CTとFTのバランス</b>が速く走るために重要です。',
    },
    stepTime: {
        title: '歩行時間（Step Time）',
        body: '<b>1歩にかかる時間</b>です。<br><br><b>計算方法</b>：CT（接地時間）＋ FT（飛行時間）<br><br>Step Timeが短い ＝ ピッチ（歩行周波数）が高いことを意味します。<br><br>速度 ＝ ピッチ × ストライドの関係があります。',
    },
    freq: {
        title: 'ピッチ（Freq：歩行周波数）',
        body: '<b>1秒間に何歩踏み出せるか</b>を示す指標です。単位は Hz（ヘルツ）。<br><br><b>計算方法</b>：1 ÷ Step Time<br><br><b>目安</b>：トップスプリンターは最高速度区間で 4.5〜5.0Hz 程度<br><br><b>速度 ＝ ピッチ × ストライド</b><br>どちらを伸ばすかがトレーニングのポイントになります。',
    },
    df: {
        title: '接地割合（DF：Duty Factor）',
        body: '1歩のうち<b>足が地面に接触している割合</b>です。<br><br><b>計算方法</b>：CT ÷ Step Time<br><br><span class="help-label help-good">値が小さいほど良い</span> 空中にいる時間が長く、バネのある走りと言えます。<br><br><b>目安</b>：スプリントでは 0.3〜0.5 程度が一般的<br><span class="help-label help-warn">0.5超</span> 接地が長く、地面に力を伝えきれていない可能性',
    },
    estSpd: {
        title: '推定速度（Est. Speed）',
        body: '各歩の Step Time と区間平均速度から推定した<b>各歩の瞬間的な速度</b>です。<br><br>Step Time が短い歩ほど速く走れていると推定されます。<br><br><span class="help-label help-warn">※参考値</span> 実際の速度変化を正確に測定するものではありません。',
    },
    stepDetail: {
        title: '各歩の詳細データについて',
        body: '各歩ごとの詳細な数値を一覧表示しています。<br><br><b>CT (s)</b>：接地時間。足が地面についている時間<br><b>FT (s)</b>：飛行時間。空中にいる時間<br><b>Step Time (s)</b>：1歩の時間（CT＋FT）<br><b>Freq (Hz)</b>：ピッチ。1秒あたりの歩数<br><b>DF</b>：接地割合（CT÷Step Time）<br><b>Est.Spd</b>：推定速度（参考値）<br><br>各項目の詳しい説明は、結果画面の各指標の <span class="help-btn" style="display:inline-flex;pointer-events:none;">?</span> ボタンでも確認できます。',
    },
};

function sprintHelp(key) {
    const h = SPRINT_HELP[key];
    if (h) showHelp(h.title, h.body);
}

// =========================================
// SprintAnalyzer クラス
// =========================================

class SprintAnalyzer {
    constructor(videoPlayer, mode = 'start', gender = 'male') {
        this.vp = videoPlayer;
        this.mode = mode;
        this.gender = gender;
        this.ageGroup = '高校生';

        this.startFrame = null;
        this.endFrame = null;
        this.touchdowns = [];
        this.toeoffs = [];
        this.waitingFor = 'start';
        this.history = [];
        this.lastResult = null;
        this._guideLinesSetup = false;

        this._updateUI();
        this._setupGuideLines();
    }

    setGender(gender) {
        this.gender = gender;
        if (this.lastResult) {
            this._reEvaluate();
        }
    }

    // =========================================
    // 動画上のスタート/エンド ガイドライン（自由移動）
    // =========================================

    _setupGuideLines() {
        const container = document.getElementById('vp-video-container');
        if (!container || this._guideLinesSetup) return;

        const startEl = document.createElement('div');
        startEl.id = 'sp-guide-start';
        startEl.className = 'guide-line guide-line--start';
        startEl.innerHTML = '<div class="guide-line-bar"></div><span class="guide-line-label">Start</span>';
        startEl.style.left = '35%';
        startEl.style.pointerEvents = 'none';

        const endEl = document.createElement('div');
        endEl.id = 'sp-guide-end';
        endEl.className = 'guide-line guide-line--end';
        endEl.innerHTML = '<div class="guide-line-bar"></div><span class="guide-line-label">End</span>';
        endEl.style.left = '65%';
        endEl.style.pointerEvents = 'none';

        const overlay = document.createElement('div');
        overlay.id = 'sp-guide-overlay';
        overlay.style.cssText = 'position:absolute;inset:0;z-index:6;touch-action:pan-y;cursor:default;';

        container.style.position = 'relative';
        container.appendChild(startEl);
        container.appendChild(endEl);
        container.appendChild(overlay);

        const HIT_PX = 52;
        let dragState = null;

        overlay.addEventListener('touchstart', (e) => {
            if (dragState) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            if (!this.vp.isLoaded()) return;
            const rect = container.getBoundingClientRect();
            const tx = e.touches[0].clientX - rect.left;
            const sPx = (parseFloat(startEl.style.left) / 100) * rect.width;
            const ePx = (parseFloat(endEl.style.left) / 100) * rect.width;
            if (Math.abs(tx - sPx) <= HIT_PX || Math.abs(tx - ePx) <= HIT_PX) {
                e.stopPropagation();
            }
        }, { passive: false });

        overlay.addEventListener('touchmove', (e) => {
            if (dragState) {
                e.preventDefault();
                e.stopPropagation();
            }
        }, { passive: false });

        overlay.addEventListener('pointerdown', (e) => {
            if (!this.vp.isLoaded() || dragState) return;
            const rect = container.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            const sPx = (parseFloat(startEl.style.left) / 100) * rect.width;
            const ePx = (parseFloat(endEl.style.left) / 100) * rect.width;
            const dS = Math.abs(clickX - sPx);
            const dE = Math.abs(clickX - ePx);

            if (dS > HIT_PX && dE > HIT_PX) return;

            e.preventDefault();
            e.stopPropagation();

            const which = dS <= dE ? 'start' : 'end';
            (which === 'start' ? startEl : endEl).classList.add('dragging');
            dragState = { which, pointerId: e.pointerId };
            overlay.style.touchAction = 'none';
            overlay.setPointerCapture(e.pointerId);
        });

        overlay.addEventListener('pointermove', (e) => {
            if (!dragState || e.pointerId !== dragState.pointerId) return;
            e.preventDefault();
            const r = container.getBoundingClientRect();
            const pct = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
            (dragState.which === 'start' ? startEl : endEl).style.left = `${pct}%`;
        });

        const finishDrag = (e) => {
            if (!dragState || e.pointerId !== dragState.pointerId) return;
            (dragState.which === 'start' ? startEl : endEl).classList.remove('dragging');
            try { overlay.releasePointerCapture(e.pointerId); } catch (_) { }
            overlay.style.touchAction = 'pan-y';
            dragState = null;
        };

        overlay.addEventListener('pointerup', finishDrag);
        overlay.addEventListener('pointercancel', finishDrag);
        overlay.addEventListener('lostpointercapture', finishDrag);

        this._guideLinesSetup = true;
    }

    _updateGuideLinePositions() {
        // no-op: guide lines are spatial markers on the video,
        // they stay where the user placed them
    }

    _getCriteria() {
        return RATING_CRITERIA[this.mode][this.gender];
    }

    // =========================================
    // 評価ロジック
    // =========================================

    _getSpeedGrade(speed) {
        const coeffKey = this.mode === 'maxspeed' ? 'maxspeed' : 'start10m';
        const coeff = AGE_COEFFICIENTS[this.ageGroup][coeffKey];
        const normalizedSpeed = speed / coeff;
        const criteria = this._getCriteria().speed;
        for (const c of criteria) {
            if (normalizedSpeed >= c.min) return c;
        }
        return criteria[criteria.length - 1];
    }

    _getCTGrade(ctMean) {
        const criteria = this._getCriteria().ct;
        for (const c of criteria) {
            if (ctMean <= c.max) return c;
        }
        return criteria[criteria.length - 1];
    }

    _getOverallGrade(speedGrade, ctGrade) {
        const gradeOrder = ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];
        const sIdx = gradeOrder.indexOf(speedGrade);
        const cIdx = gradeOrder.indexOf(ctGrade);
        const avgIdx = Math.round(sIdx * 0.6 + cIdx * 0.4);
        return gradeOrder[Math.min(avgIdx, gradeOrder.length - 1)];
    }

    _getTrainingRecs(overallGrade) {
        const recs = SPRINT_TRAINING[this.mode][overallGrade];
        return recs || SPRINT_TRAINING[this.mode]['G'];
    }

    _formatTrainingLabel(key, grade) {
        const sub = TRAINING_SUBCATEGORIES[key];
        const load = GRADE_LOAD_LEVEL[grade] || GRADE_LOAD_LEVEL.G;
        return `${sub.parentLabel}／${sub.label}（${load}）`;
    }

    _renderTrainingTags(keys, grade) {
        return keys.map(key => {
            const sub = TRAINING_SUBCATEGORIES[key];
            const colors = PARENT_CATEGORY_COLORS[sub.parent];
            const load = GRADE_LOAD_LEVEL[grade] || GRADE_LOAD_LEVEL.G;
            return `<span class="training-tag" style="color:${colors.color};background:${colors.bg};border:1px solid ${colors.border};" title="${sub.parentLabel}">${sub.label}<span class="training-tag-load">${load}</span></span>`;
        }).join('');
    }

    _reEvaluate() {
        if (!this.lastResult) return;
        const r = this.lastResult;
        r.speedGrade = this._getSpeedGrade(r.speed);
        r.ctGrade = this._getCTGrade(r.ctMean);
        r.overallGrade = this._getOverallGrade(r.speedGrade.grade, r.ctGrade.grade);
        r.trainingRecs = this._getTrainingRecs(r.overallGrade);
        this._showResult(r);
    }

    // =========================================
    // イベント登録
    // =========================================

    registerStart() {
        if (!this.vp.isLoaded()) return;
        const frame = this.vp.getCurrentFrame();
        this._pushHistory();
        this.startFrame = frame;
        this.waitingFor = 'end';
        _sprintRegFeedback();
        this._updateUI();
    }

    registerEnd() {
        if (!this.vp.isLoaded() || this.waitingFor !== 'end') return;
        const frame = this.vp.getCurrentFrame();
        this._pushHistory();
        this.endFrame = frame;
        this.waitingFor = 'td';
        _sprintRegFeedback();
        this._updateUI();
    }

    registerTD() {
        if (!this.vp.isLoaded() || this.waitingFor !== 'td') return;
        const frame = this.vp.getCurrentFrame();
        this._pushHistory();
        this.touchdowns.push(frame);
        this.waitingFor = 'to';
        _sprintRegFeedback();
        this._updateUI();
    }

    registerTO() {
        if (!this.vp.isLoaded() || this.waitingFor !== 'to') return;
        const frame = this.vp.getCurrentFrame();
        this._pushHistory();
        this.toeoffs.push(frame);
        this.waitingFor = 'td';
        _sprintRegFeedback();
        this._updateUI();
    }

    finishCT() {
        if (this.touchdowns.length === 0) return;
        if (this.touchdowns.length > this.toeoffs.length) {
            this._pushHistory();
            this.touchdowns.pop();
        }
        this.waitingFor = 'done';
        this._updateUI();
    }

    // =========================================
    // Undo / リセット
    // =========================================

    undo() {
        if (this.history.length === 0) return;
        const prev = this.history.pop();
        this.startFrame = prev.startFrame;
        this.endFrame = prev.endFrame;
        this.touchdowns = [...prev.touchdowns];
        this.toeoffs = [...prev.toeoffs];
        this.waitingFor = prev.waitingFor;
        document.getElementById('sp-result').classList.add('hidden');
        this._updateUI();
    }

    reset() {
        this.startFrame = null;
        this.endFrame = null;
        this.touchdowns = [];
        this.toeoffs = [];
        this.waitingFor = 'start';
        this.history = [];
        this.lastResult = null;
        document.getElementById('sp-result').classList.add('hidden');
        this._updateUI();
    }

    _pushHistory() {
        this.history.push({
            startFrame: this.startFrame,
            endFrame: this.endFrame,
            touchdowns: [...this.touchdowns],
            toeoffs: [...this.toeoffs],
            waitingFor: this.waitingFor,
        });
    }

    // =========================================
    // 計算エンジン
    // =========================================

    calculate() {
        const fps = this.vp.getFps();
        const distance = parseFloat(document.getElementById('sp-distance').value) || 10;
        const errors = this._validate(fps);

        if (errors.some(e => e.type === 'error')) return;

        // 動画の向きに依存せず、先に通過したフレーム→後に通過したフレームで区間を算出
        const frameFirst = Math.min(this.startFrame, this.endFrame);
        const frameLast = Math.max(this.startFrame, this.endFrame);
        const tStart = frameFirst / fps;
        const tEnd = frameLast / fps;
        const time = tEnd - tStart;
        const speed = time > 0 ? distance / time : 0;

        const ctValues = [];
        const n = Math.min(this.touchdowns.length, this.toeoffs.length);
        for (let i = 0; i < n; i++) {
            const ct = (this.toeoffs[i] - this.touchdowns[i]) / fps;
            ctValues.push(ct);
        }

        const ctMean = ctValues.reduce((a, b) => a + b, 0) / ctValues.length;
        const ctSd = Math.sqrt(
            ctValues.reduce((sum, ct) => sum + Math.pow(ct - ctMean, 2), 0) / ctValues.length
        );
        const ctMin = Math.min(...ctValues);
        const ctMax = Math.max(...ctValues);

        const stepDetails = [];
        const ftValues = [];

        for (let i = 0; i < n; i++) {
            const ct = ctValues[i];
            let ft = null;
            let stepTime = null;
            let freq = null;
            let dutyFactor = null;

            if (i < n - 1) {
                ft = (this.touchdowns[i + 1] - this.toeoffs[i]) / fps;
                stepTime = ct + ft;
                freq = 1 / stepTime;
                dutyFactor = ct / stepTime;
                ftValues.push(ft);
            }

            stepDetails.push({ step: i + 1, ct, ft, stepTime, freq, dutyFactor });
        }

        if (ftValues.length > 0) {
            const stepsWithFT = stepDetails.filter(s => s.stepTime !== null);
            const avgStepTime = stepsWithFT.reduce((sum, s) => sum + s.stepTime, 0) / stepsWithFT.length;
            for (const s of stepDetails) {
                s.estSpeed = s.stepTime !== null ? speed * (avgStepTime / s.stepTime) : null;
            }
        }

        const speedGradeInfo = this._getSpeedGrade(speed);
        const ctGradeInfo = this._getCTGrade(ctMean);
        const overallGrade = this._getOverallGrade(speedGradeInfo.grade, ctGradeInfo.grade);

        const trainingRecs = this._getTrainingRecs(overallGrade);

        this.lastResult = {
            speed,
            time,
            distance,
            ctMean,
            ctSd,
            ctMin,
            ctMax,
            stepCount: ctValues.length,
            stepDetails,
            speedGrade: speedGradeInfo,
            ctGrade: ctGradeInfo,
            overallGrade,
            trainingRecs,
            warnings: errors.filter(e => e.type === 'warning'),
        };

        this._showResult(this.lastResult);
    }

    // =========================================
    // バリデーション
    // =========================================

    _validate(fps) {
        const messages = [];

        // スタート・エンドは左右どちらでも可（動画の向きで先通過・後通過を自動判定）

        const n = Math.min(this.touchdowns.length, this.toeoffs.length);
        for (let i = 0; i < n; i++) {
            if (this.toeoffs[i] <= this.touchdowns[i]) {
                messages.push({ type: 'error', text: `CT ${i + 1}歩目: 離地が着地より前です` });
            }
        }

        if (fps && n > 0) {
            for (let i = 0; i < n; i++) {
                const ct = (this.toeoffs[i] - this.touchdowns[i]) / fps;
                if (ct < 0.050 || ct > 0.300) {
                    messages.push({ type: 'warning', text: `CT ${i + 1}歩目 (${ct.toFixed(3)}s) が通常範囲外です` });
                }
            }

            for (let i = 0; i < n - 1; i++) {
                const ft = (this.touchdowns[i + 1] - this.toeoffs[i]) / fps;
                if (ft < 0.030) {
                    messages.push({ type: 'warning', text: `FT ${i + 1}歩目 (${ft.toFixed(3)}s): 飛行時間が極端に短いです` });
                } else if (ft > 0.250) {
                    messages.push({ type: 'warning', text: `FT ${i + 1}歩目 (${ft.toFixed(3)}s): 飛行時間が極端に長いです` });
                }
            }

            for (let i = 0; i < n - 1; i++) {
                const ct = (this.toeoffs[i] - this.touchdowns[i]) / fps;
                const ft = (this.touchdowns[i + 1] - this.toeoffs[i]) / fps;
                const stepTime = ct + ft;
                const df = ct / stepTime;
                if (df > 0.70) {
                    messages.push({ type: 'warning', text: `${i + 1}歩目 Duty Factor (${df.toFixed(2)}): 接地割合が非常に高いです` });
                }
            }

            if (this.startFrame !== null && this.endFrame !== null) {
                const frameFirst = Math.min(this.startFrame, this.endFrame);
                const frameLast = Math.max(this.startFrame, this.endFrame);
                const duration = (frameLast - frameFirst) / fps;
                if (duration > 0) {
                    const distance = parseFloat(document.getElementById('sp-distance').value) || 10;
                    const speed = distance / duration;
                    if (speed < 2.0 || speed > 13.0) {
                        messages.push({ type: 'warning', text: `Speed (${speed.toFixed(2)} m/s) が通常範囲外です` });
                    }
                }
            }
        }

        return messages;
    }

    // =========================================
    // 結果表示
    // =========================================

    _showResult(result) {
        const container = document.getElementById('sp-result');
        const content = document.getElementById('sp-result-content');
        const ratingSection = document.getElementById('sp-rating-section');

        const criteria = this._getCriteria();
        const genderLabel = GENDER_LABELS[this.gender];
        const oc = GRADE_COLORS[result.overallGrade];
        const sc = GRADE_COLORS[result.speedGrade.grade];
        const cc = GRADE_COLORS[result.ctGrade.grade];

        ratingSection.innerHTML = `
            <div class="rating-mode-label">${criteria.label}</div>
            <div class="rating-overall">
                <div class="rating-badge-large" style="background:${oc.bg};color:${oc.text};box-shadow:0 0 24px ${oc.glow};">
                    ${result.overallGrade}
                </div>
                <div class="rating-overall-label">総合評価</div>
            </div>
            <div class="rating-detail-grid">
                <div class="rating-detail-card">
                    <div class="rating-detail-header">Speed <span class="help-btn" onclick="sprintHelp('speed')">?</span></div>
                    <div class="rating-badge-small" style="background:${sc.bg};color:${sc.text};box-shadow:0 0 12px ${sc.glow};">
                        ${result.speedGrade.grade}
                    </div>
                    <div class="rating-detail-value">${result.speed.toFixed(2)} m/s</div>
                    <div class="rating-detail-level">${result.speedGrade.label}</div>
                </div>
                <div class="rating-detail-card">
                    <div class="rating-detail-header">CT Average <span class="help-btn" onclick="sprintHelp('ctMean')">?</span></div>
                    <div class="rating-badge-small" style="background:${cc.bg};color:${cc.text};box-shadow:0 0 12px ${cc.glow};">
                        ${result.ctGrade.grade}
                    </div>
                    <div class="rating-detail-value">${result.ctMean.toFixed(3)} s</div>
                    <div class="rating-detail-level">${result.ctGrade.desc}</div>
                </div>
            </div>
            <div class="training-section">
                <div class="training-title">推奨トレーニング（${GRADE_LOAD_LEVEL[result.overallGrade] || '基礎'}）</div>
                <div class="training-tags">
                    ${this._renderTrainingTags(result.trainingRecs, result.overallGrade)}
                </div>
            </div>
        `;

        let warningHTML = '';
        if (result.warnings.length > 0) {
            warningHTML = result.warnings
                .map(w => `<div class="alert alert--warning">${w.text}</div>`)
                .join('');
        }

        content.innerHTML = `
            <div class="result-main">${result.speed.toFixed(2)} <span class="result-unit">m/s <span class="help-btn" onclick="sprintHelp('speed')">?</span></span>
                <span class="result-time">(${result.time.toFixed(3)}s <span class="help-btn" onclick="sprintHelp('time')">?</span>)</span>
            </div>
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-card-label">CT平均 <span class="help-btn" onclick="sprintHelp('ctMean')">?</span></div>
                    <div class="stat-card-value">${result.ctMean.toFixed(3)}s</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-label">CT SD <span class="help-btn" onclick="sprintHelp('ctSd')">?</span></div>
                    <div class="stat-card-value">${result.ctSd.toFixed(3)}</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-label">歩数 <span class="help-btn" onclick="sprintHelp('stepCount')">?</span></div>
                    <div class="stat-card-value">${result.stepCount}歩</div>
                </div>
            </div>
            <div class="stats-grid" style="margin-top:8px;">
                <div class="stat-card">
                    <div class="stat-card-label">CT最小 <span class="help-btn" onclick="sprintHelp('ctMin')">?</span></div>
                    <div class="stat-card-value">${result.ctMin.toFixed(3)}s</div>
                </div>
                <div class="stat-card">
                    <div class="stat-card-label">CT最大 <span class="help-btn" onclick="sprintHelp('ctMax')">?</span></div>
                    <div class="stat-card-value">${result.ctMax.toFixed(3)}s</div>
                </div>
                <div class="stat-card"></div>
            </div>
            ${warningHTML}
        `;

        const chartContainer = document.getElementById('sp-chart-container');
        if (chartContainer) {
            if (!result.stepDetails || result.stepDetails.length === 0) {
                chartContainer.classList.add('hidden');
            } else {
                this._drawChart(result.stepDetails);
                chartContainer.classList.remove('hidden');
            }
        }

        const detailContainer = document.getElementById('sp-step-detail');
        if (detailContainer) {
            if (!result.stepDetails || result.stepDetails.length === 0) {
                detailContainer.innerHTML = '';
                detailContainer.classList.add('hidden');
            } else {
                const hasFT = result.stepDetails.some(s => s.ft !== null);
                let tableHTML = '';

                if (!hasFT) {
                    tableHTML = `
                        <div class="step-detail-table-wrapper">
                            <table class="step-detail-table">
                                <thead><tr><th>歩</th><th>CT (s)</th></tr></thead>
                                <tbody>
                                    ${result.stepDetails.map(s => `<tr><td>${s.step}</td><td>${s.ct.toFixed(3)}</td></tr>`).join('')}
                                </tbody>
                            </table>
                        </div>`;
                } else {
                    tableHTML = `
                        <div class="step-detail-table-wrapper">
                            <table class="step-detail-table">
                                <thead>
                                    <tr><th>歩</th><th>CT (s)</th><th>FT (s)</th><th>Step Time (s)</th><th>Freq (Hz)</th><th>DF</th><th>Est.Spd</th></tr>
                                </thead>
                                <tbody>
                                    ${result.stepDetails.map(s => {
                        if (s.ft === null) {
                            return `<tr><td>${s.step}</td><td>${s.ct.toFixed(3)}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>`;
                        }
                        return `<tr><td>${s.step}</td><td>${s.ct.toFixed(3)}</td><td>${s.ft.toFixed(3)}</td><td>${s.stepTime.toFixed(3)}</td><td>${s.freq.toFixed(2)}</td><td>${s.dutyFactor.toFixed(2)}</td><td>${s.estSpeed != null ? '≈' + s.estSpeed.toFixed(2) : '—'}</td></tr>`;
                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                        <p class="step-detail-note">* 推定Speed：区間平均スピードとStep Timeの比から算出した参考値です。</p>`;
                }

                detailContainer.innerHTML = `<div class="panel-title">各歩の詳細 <span class="help-btn" onclick="sprintHelp('stepDetail')">?</span></div>${tableHTML}`;
                detailContainer.classList.remove('hidden');
            }
        }

        container.classList.remove('hidden');
        container.scrollIntoView({ behavior: 'smooth' });
    }

    _drawChart(stepDetails) {
        const ctx = document.getElementById('sprint-chart');
        if (!ctx) return;

        if (window.sprintChart) {
            window.sprintChart.destroy();
        }

        const labels = stepDetails.map(s => s.step + '歩');
        const ctData = stepDetails.map(s => s.ct);
        const ftData = stepDetails.map(s => s.ft !== null ? s.ft : null);

        window.sprintChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'CT (s)',
                        data: ctData,
                        backgroundColor: 'rgba(87, 176, 255, 0.6)',
                        borderColor: '#57b0ff',
                        borderWidth: 1,
                        yAxisID: 'y',
                        order: 2
                    },
                    {
                        label: 'FT (s)',
                        data: ftData,
                        type: 'line',
                        fill: false,
                        borderColor: '#4ade80',
                        backgroundColor: '#4ade80',
                        tension: 0.1,
                        pointRadius: 4,
                        yAxisID: 'y',
                        order: 1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                color: '#e2e8f0',
                scales: {
                    x: {
                        ticks: { color: '#64748b' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' }
                    },
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'Time (s)', color: '#64748b' },
                        ticks: { color: '#64748b' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' }
                    }
                },
                plugins: {
                    legend: { labels: { color: '#e2e8f0' } }
                }
            }
        });
    }

    // =========================================
    // スプレッドシートエクスポート
    // =========================================

    exportToSpreadsheet() {
        if (!this.lastResult) return;

        const r = this.lastResult;
        const criteria = this._getCriteria();
        const genderLabel = GENDER_LABELS[this.gender];
        const now = new Date().toLocaleString('ja-JP');
        const tab = '\t';
        const nl = '\n';

        let tsv = '';

        tsv += `Sprint Performance 評価レポート${nl}`;
        tsv += `モード${tab}${criteria.label}${nl}`;
        tsv += `性別${tab}${genderLabel}${nl}`;
        tsv += `計測日時${tab}${now}${nl}`;
        tsv += nl;

        tsv += `=== 計測結果 ===${nl}`;
        tsv += `項目${tab}値${tab}評価${tab}レベル${nl}`;
        tsv += `Speed${tab}${r.speed.toFixed(2)} m/s${tab}${r.speedGrade.grade}${tab}${r.speedGrade.label}${nl}`;
        tsv += `Time${tab}${r.time.toFixed(3)} s${tab}${tab}${nl}`;
        tsv += `CT平均${tab}${r.ctMean.toFixed(3)} s${tab}${r.ctGrade.grade}${tab}${r.ctGrade.desc}${nl}`;
        tsv += `CT SD${tab}${r.ctSd.toFixed(3)}${tab}${tab}${nl}`;
        tsv += `CT最小${tab}${r.ctMin.toFixed(3)} s${tab}${tab}${nl}`;
        tsv += `CT最大${tab}${r.ctMax.toFixed(3)} s${tab}${tab}${nl}`;
        tsv += `歩数${tab}${r.stepCount}${tab}${tab}${nl}`;
        tsv += `総合評価${tab}${r.overallGrade}${tab}${tab}${nl}`;
        tsv += nl;

        tsv += `=== 評価基準表（Speed / ${genderLabel}） ===${nl}`;
        tsv += `評価${tab}基準${tab}レベル名${nl}`;
        for (const c of criteria.speed) {
            tsv += `${c.grade}${tab}${c.desc}${tab}${c.label}${nl}`;
        }
        tsv += nl;

        tsv += `=== 評価基準表（CT Average / ${genderLabel}） ===${nl}`;
        tsv += `評価${tab}基準${nl}`;
        for (const c of criteria.ct) {
            tsv += `${c.grade}${tab}${c.desc}${nl}`;
        }
        tsv += nl;

        if (r.stepDetails && r.stepDetails.length > 0) {
            const hasFT = r.stepDetails.some(s => s.ft !== null);
            tsv += `=== 各歩詳細 ===${nl}`;
            if (hasFT) {
                tsv += `歩${tab}CT (s)${tab}FT (s)${tab}Step Time (s)${tab}Freq (Hz)${tab}DF${tab}Est.Spd${nl}`;
                for (const s of r.stepDetails) {
                    tsv += `${s.step}${tab}${s.ct.toFixed(3)}${tab}`;
                    tsv += `${s.ft !== null ? s.ft.toFixed(3) : '—'}${tab}`;
                    tsv += `${s.stepTime !== null ? s.stepTime.toFixed(3) : '—'}${tab}`;
                    tsv += `${s.freq !== null ? s.freq.toFixed(2) : '—'}${tab}`;
                    tsv += `${s.dutyFactor !== null ? s.dutyFactor.toFixed(2) : '—'}${tab}`;
                    tsv += `${s.estSpeed !== null ? s.estSpeed.toFixed(2) : '—'}${nl}`;
                }
            } else {
                tsv += `歩${tab}CT (s)${nl}`;
                for (const s of r.stepDetails) {
                    tsv += `${s.step}${tab}${s.ct.toFixed(3)}${nl}`;
                }
            }
            tsv += nl;
        }

        tsv += `=== 推奨トレーニング ===${nl}`;
        tsv += `総合評価${tab}${r.overallGrade}${nl}`;
        tsv += `負荷レベル${tab}${GRADE_LOAD_LEVEL[r.overallGrade] || '基礎'}${nl}`;
        tsv += `推奨中カテゴリ${tab}${r.trainingRecs.map(k => this._formatTrainingLabel(k, r.overallGrade)).join('、')}${nl}`;
        tsv += nl;

        tsv += `=== トレーニングカテゴリ一覧（全グレード） ===${nl}`;
        tsv += `評価${tab}負荷${tab}推奨中カテゴリ${nl}`;
        const trainMap = SPRINT_TRAINING[this.mode];
        for (const grade of ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G']) {
            tsv += `${grade}${tab}${GRADE_LOAD_LEVEL[grade]}${tab}${trainMap[grade].map(k => this._formatTrainingLabel(k, grade)).join('、')}${nl}`;
        }
        tsv += nl;

        tsv += `=== 連携用データ（他アプリ連動） ===${nl}`;
        tsv += `mode${tab}gender${tab}overall_grade${tab}load_level${tab}speed_grade${tab}ct_grade${tab}speed_mps${tab}ct_mean_s${tab}step_count${tab}training${nl}`;
        tsv += `${this.mode}${tab}${this.gender}${tab}${r.overallGrade}${tab}${GRADE_LOAD_LEVEL[r.overallGrade] || '基礎'}${tab}${r.speedGrade.grade}${tab}${r.ctGrade.grade}${tab}${r.speed.toFixed(2)}${tab}${r.ctMean.toFixed(3)}${tab}${r.stepCount}${tab}${r.trainingRecs.map(k => this._formatTrainingLabel(k, r.overallGrade)).join('、')}${nl}`;

        navigator.clipboard.writeText(tsv).then(() => {
            this._showExportToast();
        }).catch(() => {
            const textarea = document.createElement('textarea');
            textarea.value = tsv;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this._showExportToast();
        });
    }

    _showExportToast() {
        const toast = document.getElementById('sp-export-toast');
        if (!toast) return;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 2000);
    }

    // =========================================
    // UI更新
    // =========================================

    _updateUI() {
        const fps = this.vp.getFps();

        const guideStartEl = document.getElementById('sp-guide-start');
        const guideEndEl = document.getElementById('sp-guide-end');
        const guideOverlay = document.getElementById('sp-guide-overlay');
        const showLines = (this.waitingFor === 'start' || this.waitingFor === 'end');
        if (guideStartEl) guideStartEl.style.display = showLines ? '' : 'none';
        if (guideEndEl) guideEndEl.style.display = showLines ? '' : 'none';
        if (guideOverlay) guideOverlay.style.display = showLines ? '' : 'none';

        const guide = document.getElementById('sp-guide');
        const guideMessages = {
            start: '① Start通過フレームでボタンを押してください',
            end: '② End通過フレームでボタンを押してください',
            td: `③ 着地を登録してください（${this.touchdowns.length + 1}歩目）`,
            to: `③ 離地を登録してください（${this.toeoffs.length + 1}歩目）`,
            done: '✅ イベント登録完了 — 「計算」を押してください',
        };
        guide.textContent = this.vp.isLoaded()
            ? (guideMessages[this.waitingFor] || '')
            : '動画を選択してからイベントを登録してください';

        const btnStart = document.getElementById('sp-btn-start');
        const btnEnd = document.getElementById('sp-btn-end');
        btnStart.disabled = this.waitingFor !== 'start';
        btnEnd.disabled = this.waitingFor !== 'end';

        if (this.startFrame !== null) {
            btnStart.classList.remove('event-btn--highlight');
            btnStart.classList.add('event-btn--done');
            btnStart.textContent = `Start: Frame ${this.startFrame}`;
        } else {
            btnStart.classList.add('event-btn--highlight');
            btnStart.classList.remove('event-btn--done');
            btnStart.textContent = 'Start 登録';
        }

        if (this.endFrame !== null) {
            btnEnd.classList.remove('event-btn--highlight');
            btnEnd.classList.add('event-btn--done');
            btnEnd.textContent = `End: Frame ${this.endFrame}`;
        } else {
            if (this.waitingFor === 'end') {
                btnEnd.classList.add('event-btn--highlight');
            } else {
                btnEnd.classList.remove('event-btn--highlight');
            }
            btnEnd.classList.remove('event-btn--done');
            btnEnd.textContent = 'End 登録';
        }

        const seDisplay = document.getElementById('sp-start-end-display');
        if (this.startFrame !== null && this.endFrame !== null && fps > 0) {
            const frameFirst = Math.min(this.startFrame, this.endFrame);
            const frameLast = Math.max(this.startFrame, this.endFrame);
            const duration = (frameLast - frameFirst) / fps;
            const distance = parseFloat(document.getElementById('sp-distance').value) || 10;
            const speedVal = duration > 0 ? (distance / duration).toFixed(2) : '—';
            seDisplay.innerHTML = `区間: Frame ${frameFirst} → ${frameLast}（${duration.toFixed(3)}s, ${speedVal} m/s）<br><span style="font-size:0.75em;color:var(--color-text-sub);">Start線: ${this.startFrame} / End線: ${this.endFrame}</span>`;
            seDisplay.classList.remove('hidden');
        } else {
            seDisplay.classList.add('hidden');
        }

        const ctSection = document.getElementById('sp-ct-section');
        if (this.endFrame !== null) {
            ctSection.classList.remove('hidden');
        } else {
            ctSection.classList.add('hidden');
        }

        const btnTD = document.getElementById('sp-btn-td');
        const btnTO = document.getElementById('sp-btn-to');
        const ctGuide = document.getElementById('sp-ct-guide');

        btnTD.disabled = this.waitingFor !== 'td';
        btnTO.disabled = this.waitingFor !== 'to';

        btnTD.classList.remove('event-btn--highlight', 'event-btn--td-highlight', 'event-btn--done');
        btnTO.classList.remove('event-btn--highlight', 'event-btn--to-highlight', 'event-btn--done');

        if (this.waitingFor === 'td') {
            btnTD.classList.add('event-btn--td-highlight');
            if (ctGuide) ctGuide.textContent = `着地を登録（${this.touchdowns.length + 1}歩目）`;
        } else if (this.waitingFor === 'to') {
            btnTO.classList.add('event-btn--to-highlight');
            if (ctGuide) ctGuide.textContent = `離地を登録（${this.toeoffs.length + 1}歩目）`;
        } else if (this.waitingFor === 'done') {
            btnTD.disabled = true;
            btnTO.disabled = true;
            if (ctGuide) ctGuide.textContent = '✅ CT登録完了';
        }

        const floatBar = document.getElementById('ct-floating-bar');
        const floatTD = document.getElementById('ct-float-td');
        const floatTO = document.getElementById('ct-float-to');
        const floatLabel = document.getElementById('ct-float-label');
        const floatCount = document.getElementById('ct-float-count');
        const floatDone = document.getElementById('ct-float-done');

        if (floatBar) {
            const isCT = (this.waitingFor === 'td' || this.waitingFor === 'to');
            floatBar.classList.toggle('active', isCT);

            if (isCT) {
                floatTD.disabled = this.waitingFor !== 'td';
                floatTO.disabled = this.waitingFor !== 'to';
                const stepNum = this.touchdowns.length + (this.waitingFor === 'td' ? 1 : 0);
                floatCount.textContent = `${stepNum}歩目 / TD:${this.touchdowns.length} TO:${this.toeoffs.length}`;

                if (this.waitingFor === 'td') {
                    floatLabel.textContent = '👇 着地を登録';
                    floatLabel.style.color = '#fbbf24';
                } else {
                    floatLabel.textContent = '👆 離地を登録';
                    floatLabel.style.color = '#22d3ee';
                }
            }
        }

        const list = document.getElementById('sp-event-list');
        list.innerHTML = '';
        const n = Math.min(this.touchdowns.length, this.toeoffs.length);
        for (let i = 0; i < n; i++) {
            const ct = (this.toeoffs[i] - this.touchdowns[i]) / fps;
            const isError = this.toeoffs[i] <= this.touchdowns[i];
            const isWarning = !isError && (ct < 0.050 || ct > 0.300);
            let cls = '';
            if (isError) cls = 'style="color:var(--color-error)"';
            else if (isWarning) cls = 'style="color:var(--color-warning)"';

            list.innerHTML += `<li ${cls}>
                CT ${i + 1}歩目: <span class="event-frame">TD=${this.touchdowns[i]}</span>,
                <span class="event-frame">TO=${this.toeoffs[i]}</span>
                → <span class="event-computed">${ct.toFixed(3)}s</span>
                ${isError ? ' ❌' : ''}${isWarning ? ' ⚠️' : ''}
            </li>`;
        }
        if (this.touchdowns.length > this.toeoffs.length) {
            const i = this.touchdowns.length - 1;
            list.innerHTML += `<li>
                CT ${i + 1}歩目: <span class="event-frame">TD=${this.touchdowns[i]}</span>, TO=?
            </li>`;
        }

        const validation = document.getElementById('sp-validation');
        const errors = this._validate(fps);
        validation.innerHTML = errors
            .map(e => `<div class="alert alert--${e.type === 'error' ? 'error' : 'warning'}">${e.type === 'error' ? '❌' : '⚠️'} ${e.text}</div>`)
            .join('');

        const btnCalc = document.getElementById('sp-btn-calc');
        const hasErrors = errors.some(e => e.type === 'error');
        const canCalc = this.waitingFor === 'done' &&
            this.startFrame !== null &&
            this.endFrame !== null &&
            this.touchdowns.length > 0 &&
            this.toeoffs.length > 0 &&
            !hasErrors;
        btnCalc.disabled = !canCalc;
    }
}
