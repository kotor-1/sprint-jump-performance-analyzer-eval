/**
 * jump.js
 * Jump解析ロジック + S〜G評価システム（日本基準・男女別）
 * 閾値・推奨TR・年代係数は eval_dev_reference_v3.xlsx に準拠。
 *
 * 評価指標:
 *   垂直跳び / 垂直跳び（腕振り） → 跳躍高 (cm)
 *   連続ジャンプ / 連続右足・連続左足     → バネ指数平均
 */

function _jumpRegFeedback() {
    try {
        if (navigator.vibrate) navigator.vibrate(10);
    } catch (_) { /* noop */ }
}

// =========================================
// 評価基準テーブル
// =========================================

const JUMP_CRITERIA = {
    cmj: {
        male: {
            label: '垂直跳び / 男子',
            metric: [
                { grade: 'S', min: 65, label: '日本トップ', desc: '≥65 cm' },
                { grade: 'A', min: 55, label: '実業団・大学トップ', desc: '55–64 cm' },
                { grade: 'B', min: 45, label: '大学・高校トップ', desc: '45–54 cm' },
                { grade: 'C', min: 35, label: '中学・小学トップ', desc: '35–44 cm' },
                { grade: 'D', min: 28, label: '中学上位', desc: '28–34 cm' },
                { grade: 'E', min: 22, label: '一般', desc: '22–27 cm' },
                { grade: 'F', min: 16, label: '初級', desc: '16–21 cm' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<16 cm' },
            ],
        },
        female: {
            label: '垂直跳び / 女子',
            metric: [
                { grade: 'S', min: 50, label: '日本トップ', desc: '≥50 cm' },
                { grade: 'A', min: 42, label: '実業団・大学トップ', desc: '42–49 cm' },
                { grade: 'B', min: 35, label: '大学・高校トップ', desc: '35–41 cm' },
                { grade: 'C', min: 27, label: '中学・小学トップ', desc: '27–34 cm' },
                { grade: 'D', min: 22, label: '中学上位', desc: '22–26 cm' },
                { grade: 'E', min: 17, label: '一般', desc: '17–21 cm' },
                { grade: 'F', min: 12, label: '初級', desc: '12–16 cm' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<12 cm' },
            ],
        },
    },
    cmj_arm: {
        male: {
            label: '垂直跳び（腕振り）/ 男子',
            metric: [
                { grade: 'S', min: 72, label: '日本トップ', desc: '≥72 cm' },
                { grade: 'A', min: 62, label: '実業団・大学トップ', desc: '62–71 cm' },
                { grade: 'B', min: 50, label: '大学・高校トップ', desc: '50–61 cm' },
                { grade: 'C', min: 40, label: '中学・小学トップ', desc: '40–49 cm' },
                { grade: 'D', min: 32, label: '中学上位', desc: '32–39 cm' },
                { grade: 'E', min: 25, label: '一般', desc: '25–31 cm' },
                { grade: 'F', min: 18, label: '初級', desc: '18–24 cm' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<18 cm' },
            ],
        },
        female: {
            label: '垂直跳び（腕振り）/ 女子',
            metric: [
                { grade: 'S', min: 55, label: '日本トップ', desc: '≥55 cm' },
                { grade: 'A', min: 47, label: '実業団・大学トップ', desc: '47–54 cm' },
                { grade: 'B', min: 39, label: '大学・高校トップ', desc: '39–46 cm' },
                { grade: 'C', min: 31, label: '中学・小学トップ', desc: '31–38 cm' },
                { grade: 'D', min: 25, label: '中学上位', desc: '25–30 cm' },
                { grade: 'E', min: 19, label: '一般', desc: '19–24 cm' },
                { grade: 'F', min: 14, label: '初級', desc: '14–18 cm' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<14 cm' },
            ],
        },
    },
    /** 腕振り効果（腕あり跳躍高 − 腕なし跳躍高）。正規化は raw ÷ 年代係数 cmj_diff */
    cmj_diff: {
        male: {
            label: 'CMJ腕振り効果 / 男子',
            metric: [
                { grade: 'S', min: 12, label: '非常に高い腕振り貢献', desc: '≥12 cm' },
                { grade: 'A', min: 10, label: '高い', desc: '10–11 cm' },
                { grade: 'B', min: 8, label: '良好', desc: '8–9 cm' },
                { grade: 'C', min: 6, label: '平均', desc: '6–7 cm' },
                { grade: 'D', min: 4, label: 'やや低い', desc: '4–5 cm' },
                { grade: 'E', min: 3, label: '低い', desc: '3 cm' },
                { grade: 'F', min: 2, label: '要改善', desc: '2 cm' },
                { grade: 'G', min: 0, label: '優先改善', desc: '<2 cm' },
            ],
        },
        female: {
            label: 'CMJ腕振り効果 / 女子',
            metric: [
                { grade: 'S', min: 10, label: '非常に高い腕振り貢献', desc: '≥10 cm' },
                { grade: 'A', min: 8, label: '高い', desc: '8–9 cm' },
                { grade: 'B', min: 7, label: '良好', desc: '7 cm' },
                { grade: 'C', min: 5, label: '平均', desc: '5–6 cm' },
                { grade: 'D', min: 3, label: 'やや低い', desc: '3–4 cm' },
                { grade: 'E', min: 2, label: '低い', desc: '2 cm' },
                { grade: 'F', min: 1, label: '要改善', desc: '1 cm' },
                { grade: 'G', min: 0, label: '優先改善', desc: '<1 cm' },
            ],
        },
    },
    rj: {
        male: {
            label: '連続ジャンプ / 男子',
            metric: [
                { grade: 'S', min: 2.80, label: '日本トップ', desc: '≥2.80' },
                { grade: 'A', min: 2.30, label: '実業団・大学トップ', desc: '2.30–2.79' },
                { grade: 'B', min: 1.80, label: '大学・高校トップ', desc: '1.80–2.29' },
                { grade: 'C', min: 1.20, label: '中学・小学トップ', desc: '1.20–1.79' },
                { grade: 'D', min: 0.80, label: '中学上位', desc: '0.80–1.19' },
                { grade: 'E', min: 0.50, label: '一般', desc: '0.50–0.79' },
                { grade: 'F', min: 0.30, label: '初級', desc: '0.30–0.49' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<0.30' },
            ],
        },
        female: {
            label: '連続ジャンプ / 女子',
            metric: [
                { grade: 'S', min: 2.30, label: '日本トップ', desc: '≥2.30' },
                { grade: 'A', min: 1.90, label: '実業団・大学トップ', desc: '1.90–2.29' },
                { grade: 'B', min: 1.50, label: '大学・高校トップ', desc: '1.50–1.89' },
                { grade: 'C', min: 1.00, label: '中学・小学トップ', desc: '1.00–1.49' },
                { grade: 'D', min: 0.70, label: '中学上位', desc: '0.70–0.99' },
                { grade: 'E', min: 0.45, label: '一般', desc: '0.45–0.69' },
                { grade: 'F', min: 0.25, label: '初級', desc: '0.25–0.44' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<0.25' },
            ],
        },
    },
    rj_single: {
        male: {
            label: '連続右足・連続左足 / 男子',
            metric: [
                { grade: 'S', min: 1.80, label: '日本トップ', desc: '≥1.80' },
                { grade: 'A', min: 1.45, label: '実業団・大学トップ', desc: '1.45–1.79' },
                { grade: 'B', min: 1.10, label: '大学・高校トップ', desc: '1.10–1.44' },
                { grade: 'C', min: 0.75, label: '中学・小学トップ', desc: '0.75–1.09' },
                { grade: 'D', min: 0.50, label: '中学上位', desc: '0.50–0.74' },
                { grade: 'E', min: 0.30, label: '一般', desc: '0.30–0.49' },
                { grade: 'F', min: 0.18, label: '初級', desc: '0.18–0.29' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<0.18' },
            ],
        },
        female: {
            label: '連続右足・連続左足 / 女子',
            metric: [
                { grade: 'S', min: 1.45, label: '日本トップ', desc: '≥1.45' },
                { grade: 'A', min: 1.15, label: '実業団・大学トップ', desc: '1.15–1.44' },
                { grade: 'B', min: 0.90, label: '大学・高校トップ', desc: '0.90–1.14' },
                { grade: 'C', min: 0.60, label: '中学・小学トップ', desc: '0.60–0.89' },
                { grade: 'D', min: 0.40, label: '中学上位', desc: '0.40–0.59' },
                { grade: 'E', min: 0.25, label: '一般', desc: '0.25–0.39' },
                { grade: 'F', min: 0.15, label: '初級', desc: '0.15–0.24' },
                { grade: 'G', min: 0, label: 'ビギナー', desc: '<0.15' },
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

const AGE_COEFFICIENTS = {
  小学生: { start10m: 0.72, cmj: 0.68, cmj_arm: 0.68, cmj_diff: 0.70, rj: 0.62, rj_single: 0.62 },
  中学生: { start10m: 0.88, cmj: 0.84, cmj_arm: 0.84, cmj_diff: 0.86, rj: 0.80, rj_single: 0.80 },
  高校生: { start10m: 1.00, cmj: 1.00, cmj_arm: 1.00, cmj_diff: 1.00, rj: 1.00, rj_single: 1.00 },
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

const JUMP_TRAINING = {
    cmj: {
        S: ['max_propulsion', 'cod_cutting', 'cod_decel'],
        A: ['max_propulsion', 'cod_cutting', 'accel_power'],
        B: ['accel_power', 'max_propulsion', 'core_posture'],
        C: ['accel_power', 'core_posture', 'movement_rom'],
        D: ['core_posture', 'movement_rom', 'accel_power'],
        E: ['core_posture', 'movement_rom', 'injury_hip'],
        F: ['core_posture', 'injury_hip', 'movement_rom'],
        G: ['core_posture', 'injury_hip', 'movement_rom'],
    },
    cmj_arm: {
        S: ['max_armswing', 'cod_cutting', 'cod_decel'],
        A: ['max_armswing', 'cod_cutting', 'accel_power'],
        B: ['accel_power', 'max_armswing', 'core_posture'],
        C: ['accel_power', 'core_posture', 'movement_rom'],
        D: ['core_posture', 'movement_rom', 'accel_power'],
        E: ['core_posture', 'movement_rom', 'injury_hip'],
        F: ['core_posture', 'injury_hip', 'movement_rom'],
        G: ['core_posture', 'injury_hip', 'movement_rom'],
    },
    rj: {
        S: ['max_propulsion', 'cod_cutting', 'cod_decel'],
        A: ['max_propulsion', 'cod_cutting', 'accel_power'],
        B: ['max_propulsion', 'accel_power', 'core_posture'],
        C: ['accel_power', 'core_posture', 'movement_rom'],
        D: ['core_posture', 'movement_rom', 'injury_hip'],
        E: ['core_posture', 'movement_rom', 'injury_hip'],
        F: ['core_posture', 'injury_hip', 'movement_rom'],
        G: ['core_posture', 'injury_hip', 'movement_rom'],
    },
    rj_single: {
        S: ['cod_cutting', 'max_propulsion', 'cod_decel'],
        A: ['cod_cutting', 'max_propulsion', 'accel_power'],
        B: ['cod_cutting', 'accel_power', 'core_posture'],
        C: ['core_posture', 'accel_power', 'injury_hip'],
        D: ['core_posture', 'injury_hip', 'movement_rom'],
        E: ['injury_hip', 'core_posture', 'movement_rom'],
        F: ['injury_hip', 'core_posture', 'movement_rom'],
        G: ['injury_hip', 'core_posture', 'movement_rom'],
    },
    cmj_diff: {
        S: ['max_armswing', 'cod_cutting', 'cod_decel'],
        A: ['max_armswing', 'cod_cutting', 'accel_power'],
        B: ['accel_power', 'max_armswing', 'core_twist'],
        C: ['accel_power', 'core_twist', 'movement_coord'],
        D: ['core_twist', 'movement_coord', 'accel_power'],
        E: ['core_twist', 'movement_coord', 'injury_hip'],
        F: ['core_twist', 'movement_coord', 'injury_hip'],
        G: ['core_twist', 'injury_hip', 'movement_coord'],
    },
};

/** 連続右足・左足の左右差(%)評価。値が小さいほど良い（asymmetry <= max の最初の行がグレード） */
const LR_DIFF_CRITERIA = [
    { grade: 'S', max: 5, desc: '≤5%' },
    { grade: 'A', max: 8, desc: '6–8%' },
    { grade: 'B', max: 10, desc: '9–10%' },
    { grade: 'C', max: 15, desc: '11–15%' },
    { grade: 'D', max: 20, desc: '16–20%' },
    { grade: 'E', max: 25, desc: '21–25%' },
    { grade: 'F', max: 30, desc: '26–30%' },
    { grade: 'G', max: Infinity, desc: '>30%' },
];

/** 左右差グレード別推奨（eval_dev_reference_v3.xlsx metric_key=lr_diff） */
const LR_DIFF_TRAINING = {
    S: ['cod_cutting', 'max_propulsion', 'accel_power'],
    A: ['cod_cutting', 'max_propulsion', 'accel_power'],
    B: ['cod_cutting', 'core_twist', 'accel_power'],
    C: ['injury_hip', 'core_twist', 'movement_coord'],
    D: ['injury_hip', 'core_twist', 'movement_coord'],
    E: ['injury_hip', 'core_twist', 'movement_coord'],
    F: ['injury_hip', 'core_twist', 'movement_coord'],
    G: ['injury_hip', 'core_twist', 'movement_coord'],
};

// =========================================
// ヘルプテキスト（指標解説）
// =========================================

const JUMP_HELP = {
    jumpHeight: {
        title: '跳躍高（Jump Height）',
        body: 'ジャンプの<b>高さ</b>です。<br><br><b>計算方法</b>：滞空時間から物理公式（h = g × t² ÷ 8）で算出<br><br>体の重心がどれだけ高く上がったかを示し、<b>下肢のパワー（爆発力）</b>の指標になります。<br><br>腕振りなしの垂直跳びは腕を使わずに跳ぶため、純粋な脚力を評価できます。腕振りありとの差が大きいほど、腕の使い方が上手いと言えます。',
    },
    flightTime: {
        title: '滞空時間（Flight Time）',
        body: '足が地面から離れてから着地するまでの<b>空中にいる時間</b>です。<br><br>離地のフレームと着地のフレームの差を fps で割って計算します。<br><br>滞空時間が長い ＝ <b>高く跳べている</b>ことを意味します。',
    },
    rjIndex: {
        title: 'バネ指数',
        body: '連続ジャンプの能力を示す<b>最も重要な指標</b>です。<br><br><b>計算方法</b>：跳躍高（m）÷ 接地時間（s）<br><br><span class="help-label help-good">短い接地時間で高く跳べるほど高い値</span><br><br>脚の<b>バネ力（伸張−短縮サイクル）</b>が優れていることを意味します。<br><br><b>スプリント能力との相関が非常に高い</b>指標として知られており、走りの速さを予測する重要な数値です。',
    },
    rjMax: {
        title: 'バネ指数 最高値',
        body: '反復ジャンプの中で<b>最も高かったバネ指数</b>です。<br><br>選手の最高パフォーマンスを示す指標として参考にします。<br><br>平均値との差が大きい場合、安定性に課題がある可能性があります。',
    },
    rjSd: {
        title: 'バネ指数のばらつき',
        body: '反復ジャンプにおけるバネ指数の<b>ばらつき</b>を示します。<br><br><span class="help-label help-good">0に近いほど良い</span> 安定して同じパフォーマンスのジャンプができていることを意味します。<br><br>疲労による後半の低下がある場合、この値が大きくなります。',
    },
    repCount: {
        title: '反復数',
        body: '連続ジャンプを何回連続で行ったかの<b>回数</b>です。<br><br>通常 5 回で実施しますが、3〜10 回の範囲で設定できます。<br><br>回数が多いほど疲労の影響が出やすくなり、持久力の要素も評価できます。',
    },
    rjCt: {
        title: '接地時間（CT：Contact Time）',
        body: '連続ジャンプにおける<b>各反復の接地時間</b>です。<br><br>着地してから再び跳び上がるまでの時間で、<span class="help-label help-good">短いほど良い</span>です。<br><br>「<b>できるだけ短い時間で、できるだけ高く</b>」が連続ジャンプの基本です。',
    },
    rjFt: {
        title: '飛行時間（FT：Flight Time）',
        body: '連続ジャンプにおける<b>各反復の空中時間</b>です。<br><br><span class="help-label help-good">長いほど高く跳べている</span>ことを意味します。<br><br>接地時間を短くしながら飛行時間を長くできることが理想です。',
    },
    rjH: {
        title: '跳躍高（H：Height）',
        body: '各反復ジャンプでの<b>跳躍高</b>（cm）です。<br><br>飛行時間から物理公式で計算されます。<br><br>反復の中で大きなばらつきがないか確認しましょう。',
    },
    asymmetry: {
        title: '左右差（Asymmetry）',
        body: '右足と左足のバネ指数平均の差を<b>百分率</b>で表したものです。<br><br><b>S〜G評価</b>：左右差が<b>小さいほど高評価</b>です（≤5% が S）。<br><br><span class="help-label help-good">10%以内</span> 良好なバランス<br><span class="help-label help-warn">10〜15%</span> やや左右差あり<br><span class="help-label help-bad">15%以上</span> 怪我のリスクが高まる可能性<br><br>評価に応じた推奨トレーニングカテゴリを表示します。連続右足と連続左足の両方を測定すると自動計算されます。',
    },
    rjDetail: {
        title: '各反復の詳細データについて',
        body: '各反復ごとの詳細な数値を一覧表示しています。<br><br><b>CT (s)</b>：接地時間。着地から離地までの時間<br><b>FT (s)</b>：飛行時間。空中にいる時間<br><b>H (cm)</b>：跳躍高。飛行時間から計算した高さ<br><b>バネ</b>：バネ指数。跳躍高÷接地時間<br><br>各項目の詳しい説明は <span class="help-btn" style="display:inline-flex;pointer-events:none;">?</span> ボタンでも確認できます。',
    },
};

function jumpHelp(key) {
    const h = JUMP_HELP[key];
    if (h) showHelp(h.title, h.body);
}

// =========================================
// JumpAnalyzer クラス
// =========================================

class JumpAnalyzer {
    constructor(videoPlayer, gender = 'male') {
        this.vp = videoPlayer;
        this.gender = gender;
        this.ageGroup = '高校生';
        this.activeTab = 'cmj';

        this.state = {
            cmj: this._newCmjState(),
            cmj_arm: this._newCmjState(),
        };

        this.rjState = {
            rj: this._newRjState(5),
            rj_right: this._newRjState(5),
            rj_left: this._newRjState(5),
        };

        this.lastResults = {};
        this.lastRjResult = { rj_right: null, rj_left: null };
    }

    setGender(gender) {
        this.gender = gender;
        for (const tabId of Object.keys(this.lastResults)) {
            this._reShowResult(tabId);
        }
    }

    _getCriteriaKey(tabId) {
        if (tabId === 'rj_right' || tabId === 'rj_left') return 'rj_single';
        if (tabId === 'cmj_diff') return 'cmj_diff';
        return tabId;
    }

    _getCriteria(tabId) {
        return JUMP_CRITERIA[this._getCriteriaKey(tabId)][this.gender];
    }

    _getCmjDiffGrade(normalizedDiff) {
        const criteria = this._getCriteria('cmj_diff').metric;
        for (const c of criteria) {
            if (normalizedDiff >= c.min) return c;
        }
        return criteria[criteria.length - 1];
    }

    _tryShowCmjDiff() {
        const cmj = this.lastResults['cmj'];
        const cmjArm = this.lastResults['cmj_arm'];
        const panels = document.querySelectorAll('.cmj-diff-compare-panel');
        if (!cmj || !cmjArm) {
            panels.forEach(el => {
                el.classList.add('hidden');
                el.innerHTML = '';
            });
            return;
        }

        const diff = cmjArm.heightCm - cmj.heightCm;
        const coeff = AGE_COEFFICIENTS[this.ageGroup]['cmj_diff'];
        const normalizedDiff = diff / coeff;

        const gradeInfo = this._getCmjDiffGrade(normalizedDiff);
        const trainingRecs = this._getTrainingRecs('cmj_diff', gradeInfo.grade);
        const criteriaMeta = this._getCriteria('cmj_diff');
        const gc = GRADE_COLORS[gradeInfo.grade];

        const html = `
            <div class="result-card" style="margin-top:0;border:1px solid rgba(87,176,255,0.25);background:rgba(15,23,42,0.35);">
                <div class="panel-title">${criteriaMeta.label}</div>
                <div class="stats-grid" style="grid-template-columns: 1fr 1fr;margin-bottom:12px;">
                    <div class="stat-card" style="border:1px solid rgba(167,139,250,0.25);">
                        <div class="stat-card-label">腕振り効果（実測差）</div>
                        <div style="display:flex;align-items:baseline;gap:4px;">
                            <span style="font-size:1.75rem;font-weight:800;color:#a78bfa;">${diff.toFixed(1)}</span>
                            <span style="font-size:0.85rem;color:var(--color-text-sub);">cm</span>
                        </div>
                    </div>
                    <div class="stat-card" style="border:1px solid var(--color-border);">
                        <div class="stat-card-label">年代補正後（比較用）</div>
                        <div style="display:flex;align-items:baseline;gap:4px;">
                            <span style="font-size:1.75rem;font-weight:800;color:var(--color-text);">${normalizedDiff.toFixed(2)}</span>
                            <span style="font-size:0.85rem;color:var(--color-text-sub);">cm 相当</span>
                        </div>
                    </div>
                </div>
                <div class="rating-overall" style="margin-bottom:12px;">
                    <div class="rating-badge-large" style="background:${gc.bg};color:${gc.text};box-shadow:0 0 20px ${gc.glow};">
                        ${gradeInfo.grade}
                    </div>
                    <div class="rating-overall-label">${gradeInfo.label}（${gradeInfo.desc}）</div>
                </div>
                <div class="training-section">
                    <div class="training-title">推奨トレーニング（${GRADE_LOAD_LEVEL[gradeInfo.grade] || '基礎'}）</div>
                    <div class="training-tags">
                        ${this._renderTrainingTags(trainingRecs, gradeInfo.grade)}
                    </div>
                </div>
            </div>
        `;

        panels.forEach(el => {
            el.classList.remove('hidden');
            el.innerHTML = html;
        });
    }

    _getGrade(tabId, rawValue) {
        const coeffKey = tabId === 'rj_right' || tabId === 'rj_left' ? 'rj_single' : tabId;
        const coeff = AGE_COEFFICIENTS[this.ageGroup][coeffKey] ?? 1.00;
        const normalizedValue = rawValue / coeff;

        const criteria = this._getCriteria(tabId).metric;
        for (const c of criteria) {
            if (normalizedValue >= c.min) return c;
        }
        return criteria[criteria.length - 1];
    }

    _getTrainingRecs(tabId, grade) {
        const key = this._getCriteriaKey(tabId);
        const recs = JUMP_TRAINING[key][grade];
        return recs || JUMP_TRAINING[key]['G'];
    }

    _getLrDiffGrade(asymmetryPct) {
        for (const row of LR_DIFF_CRITERIA) {
            if (asymmetryPct <= row.max) return row;
        }
        return LR_DIFF_CRITERIA[LR_DIFF_CRITERIA.length - 1];
    }

    _getLrDiffTrainingRecs(grade) {
        return LR_DIFF_TRAINING[grade] || LR_DIFF_TRAINING.G;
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

    _newCmjState() {
        return { takeoffFrame: null, landingFrame: null, waitingFor: 'takeoff', history: [] };
    }

    _newRjState(reps) {
        return { reps, touchdowns: [], toeoffs: [], waitingFor: 'td', stepIndex: 0, history: [] };
    }

    // =========================================
    // タブ切替
    // =========================================

    switchTab(tabId) {
        this.activeTab = tabId;
        document.querySelectorAll('#jump-tabs .tab').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabId);
        });
        document.querySelectorAll('.tab-content').forEach(el => {
            el.classList.toggle('active', el.id === `tab-${tabId}`);
        });
        this._updateJumpFloatingBar();
    }

    // =========================================
    // CMJ / CMJ腕振り
    // =========================================

    registerEvent(tabId, eventType) {
        if (!this.vp.isLoaded()) return;
        const s = this.state[tabId];
        if (!s) return;
        let registered = false;
        if (eventType === 'takeoff' && s.waitingFor === 'takeoff') {
            this._pushCmjHistory(tabId);
            s.takeoffFrame = this.vp.getCurrentFrame();
            s.waitingFor = 'landing';
            registered = true;
        } else if (eventType === 'landing' && s.waitingFor === 'landing') {
            this._pushCmjHistory(tabId);
            s.landingFrame = this.vp.getCurrentFrame();
            s.waitingFor = 'done';
            registered = true;
        }
        if (registered) _jumpRegFeedback();
        this._updateCmjUI(tabId);
    }

    undo(tabId) {
        const s = this.state[tabId];
        if (!s || s.history.length === 0) return;
        const prev = s.history.pop();
        s.takeoffFrame = prev.takeoffFrame;
        s.landingFrame = prev.landingFrame;
        s.waitingFor = prev.waitingFor;
        document.getElementById(`${tabId}-result`).classList.add('hidden');
        delete this.lastResults[tabId];
        this._updateCmjUI(tabId);
        if (tabId === 'cmj' || tabId === 'cmj_arm') this._tryShowCmjDiff();
    }

    resetTab(tabId) {
        this.state[tabId] = this._newCmjState();
        delete this.lastResults[tabId];
        document.getElementById(`${tabId}-result`).classList.add('hidden');
        this._updateCmjUI(tabId);
        if (tabId === 'cmj' || tabId === 'cmj_arm') this._tryShowCmjDiff();
    }

    _pushCmjHistory(tabId) {
        const s = this.state[tabId];
        s.history.push({ takeoffFrame: s.takeoffFrame, landingFrame: s.landingFrame, waitingFor: s.waitingFor });
    }

    calculate(tabId) {
        const s = this.state[tabId];
        if (!s || s.takeoffFrame === null || s.landingFrame === null) return;
        const fps = this.vp.getFps();
        const errors = this._validateCmj(tabId, fps);
        if (errors.some(e => e.type === 'error')) return;

        const ft = (s.landingFrame - s.takeoffFrame) / fps;
        const heightM = 9.81 * ft * ft / 8;
        const heightCm = heightM * 100;
        const warnings = errors.filter(e => e.type === 'warning');
        if (heightCm < 5 || heightCm > 80) {
            warnings.push({ type: 'warning', text: `跳躍高 (${heightCm.toFixed(1)}cm) が通常範囲外です` });
        }

        const gradeInfo = this._getGrade(tabId, heightCm);
        const trainingRecs = this._getTrainingRecs(tabId, gradeInfo.grade);
        const result = { ft, heightCm, gradeInfo, trainingRecs, warnings, tabId };
        this.lastResults[tabId] = result;
        this._showCmjResult(tabId, result);
    }

    _validateCmj(tabId, fps) {
        const s = this.state[tabId];
        const messages = [];
        if (s.takeoffFrame !== null && s.landingFrame !== null) {
            if (s.landingFrame <= s.takeoffFrame) {
                messages.push({ type: 'error', text: 'Landing は Takeoff より後のフレームを指定してください' });
            }
        }
        return messages;
    }

    _showCmjResult(tabId, result) {
        const container = document.getElementById(`${tabId}-result`);
        const content = document.getElementById(`${tabId}-result-content`);
        const ratingSection = document.getElementById(`${tabId}-rating-section`);

        const criteria = this._getCriteria(tabId);
        const gc = GRADE_COLORS[result.gradeInfo.grade];

        ratingSection.innerHTML = `
            <div class="rating-mode-label">${criteria.label}</div>
            <div class="rating-overall">
                <div class="rating-badge-large" style="background:${gc.bg};color:${gc.text};box-shadow:0 0 24px ${gc.glow};">
                    ${result.gradeInfo.grade}
                </div>
                <div class="rating-overall-label">${result.gradeInfo.label}</div>
            </div>
            <div class="training-section">
                <div class="training-title">推奨トレーニング（${GRADE_LOAD_LEVEL[result.gradeInfo.grade] || '基礎'}）</div>
                <div class="training-tags">
                    ${this._renderTrainingTags(result.trainingRecs, result.gradeInfo.grade)}
                </div>
            </div>
        `;

        let warningHTML = result.warnings.map(w => `<div class="alert alert--warning">${w.text}</div>`).join('');
        content.innerHTML = `
            <div class="stats-grid" style="grid-template-columns: 1fr 1fr;">
                <div class="stat-card" style="border:1px solid rgba(87,176,255,0.2);">
                    <div class="stat-card-label">跳躍高 <span class="help-btn" onclick="jumpHelp('jumpHeight')">?</span></div>
                    <div style="display:flex;align-items:baseline;gap:4px;">
                        <span style="font-size:2rem;font-weight:800;color:var(--color-primary);">${result.heightCm.toFixed(1)}</span>
                        <span style="font-size:0.85rem;color:var(--color-text-sub);">cm</span>
                    </div>
                </div>
                <div class="stat-card" style="border:1px solid var(--color-border);">
                    <div class="stat-card-label">滞空時間 <span class="help-btn" onclick="jumpHelp('flightTime')">?</span></div>
                    <div style="display:flex;align-items:baseline;gap:4px;">
                        <span style="font-size:2rem;font-weight:800;color:var(--color-text);">${result.ft.toFixed(3)}</span>
                        <span style="font-size:0.85rem;color:var(--color-text-sub);">s</span>
                    </div>
                </div>
            </div>
            ${warningHTML}
        `;

        container.classList.remove('hidden');
        container.scrollIntoView({ behavior: 'smooth' });
        this._tryShowCmjDiff();
    }

    _updateCmjUI(tabId) {
        const s = this.state[tabId];
        if (!s) return;
        const fps = this.vp.getFps();
        const guide = document.getElementById(`${tabId}-guide`);
        const btnTakeoff = document.getElementById(`${tabId}-btn-takeoff`);
        const btnLanding = document.getElementById(`${tabId}-btn-landing`);
        const evDisplay = document.getElementById(`${tabId}-event-display`);
        const validation = document.getElementById(`${tabId}-validation`);
        const btnCalc = document.getElementById(`${tabId}-btn-calc`);

        if (!this.vp.isLoaded()) {
            guide.textContent = '動画を選択してからイベントを登録してください';
        } else if (s.waitingFor === 'takeoff') {
            guide.textContent = '① 離地（Takeoff）フレームでボタンを押してください';
        } else if (s.waitingFor === 'landing') {
            guide.textContent = '② 着地（Landing）フレームでボタンを押してください';
        } else {
            guide.textContent = '✅ イベント登録完了 — 「計算」を押してください';
        }

        btnTakeoff.disabled = s.waitingFor !== 'takeoff';
        btnLanding.disabled = s.waitingFor !== 'landing';

        btnTakeoff.classList.remove('event-btn--highlight', 'event-btn--to-highlight', 'event-btn--done');
        btnLanding.classList.remove('event-btn--highlight', 'event-btn--td-highlight', 'event-btn--done');

        if (s.takeoffFrame !== null) {
            btnTakeoff.classList.add('event-btn--done');
            btnTakeoff.textContent = `離地: Frame ${s.takeoffFrame}`;
        } else {
            btnTakeoff.classList.add('event-btn--to-highlight');
            btnTakeoff.textContent = '離地 登録';
        }

        if (s.landingFrame !== null) {
            btnLanding.classList.add('event-btn--done');
            btnLanding.textContent = `着地: Frame ${s.landingFrame}`;
        } else {
            if (s.waitingFor === 'landing') btnLanding.classList.add('event-btn--td-highlight');
            btnLanding.textContent = '着地 登録';
        }

        if (s.takeoffFrame !== null && s.landingFrame !== null && fps > 0) {
            const ft = (s.landingFrame - s.takeoffFrame) / fps;
            evDisplay.innerHTML = `<div class="event-status">離地: <span class="event-frame">${s.takeoffFrame}</span> → 着地: <span class="event-frame">${s.landingFrame}</span>（滞空 ${ft.toFixed(3)}s）</div>`;
        } else if (s.takeoffFrame !== null) {
            evDisplay.innerHTML = `<div class="event-status" style="background:var(--color-primary-light);color:var(--color-primary-dark)">離地: <span class="event-frame">${s.takeoffFrame}</span> → 着地: ?</div>`;
        } else {
            evDisplay.innerHTML = '';
        }

        const errors = this._validateCmj(tabId, fps);
        validation.innerHTML = errors.map(e => `<div class="alert alert--${e.type === 'error' ? 'error' : 'warning'}">${e.type === 'error' ? '❌' : '⚠️'} ${e.text}</div>`).join('');
        btnCalc.disabled = !(s.waitingFor === 'done' && !errors.some(e => e.type === 'error'));

        this._updateJumpFloatingBar();
    }

    // =========================================
    // RJ イベント登録
    // =========================================

    onRepsChanged(tabId) {
        const sel = document.getElementById(`${tabId}-reps`);
        const reps = parseInt(sel.value);
        this.rjState[tabId] = this._newRjState(reps);
        delete this.lastResults[tabId];
        document.getElementById(`${tabId}-result`).classList.add('hidden');
        this._updateRjUI(tabId);
    }

    registerRjEvent(tabId, eventType) {
        if (!this.vp.isLoaded()) return;
        const s = this.rjState[tabId];
        if (!s || s.waitingFor === 'done') return;

        let registered = false;
        if (eventType === 'td' && s.waitingFor === 'td') {
            this._pushRjHistory(tabId);
            s.touchdowns.push(this.vp.getCurrentFrame());
            registered = true;
            if (s.touchdowns.length === s.reps + 1) {
                s.waitingFor = 'done';
                s.stepIndex++;
                _jumpRegFeedback();
                this._updateRjUI(tabId);
                this._calculateRj(tabId);
                return;
            }
            s.waitingFor = 'to';
            s.stepIndex++;
        } else if (eventType === 'to' && s.waitingFor === 'to') {
            this._pushRjHistory(tabId);
            s.toeoffs.push(this.vp.getCurrentFrame());
            s.waitingFor = 'td';
            s.stepIndex++;
            registered = true;
        }

        if (registered) _jumpRegFeedback();
        this._updateRjUI(tabId);
    }

    undoRj(tabId) {
        const s = this.rjState[tabId];
        if (!s || s.history.length === 0) return;
        const prev = s.history.pop();
        s.touchdowns = [...prev.touchdowns];
        s.toeoffs = [...prev.toeoffs];
        s.waitingFor = prev.waitingFor;
        s.stepIndex = prev.stepIndex;
        delete this.lastResults[tabId];
        document.getElementById(`${tabId}-result`).classList.add('hidden');
        this._updateRjUI(tabId);
    }

    resetRjTab(tabId) {
        const reps = this.rjState[tabId]?.reps || 5;
        this.rjState[tabId] = this._newRjState(reps);
        delete this.lastResults[tabId];
        document.getElementById(`${tabId}-result`).classList.add('hidden');
        this._updateRjUI(tabId);
    }

    _pushRjHistory(tabId) {
        const s = this.rjState[tabId];
        s.history.push({
            touchdowns: [...s.touchdowns], toeoffs: [...s.toeoffs],
            waitingFor: s.waitingFor, stepIndex: s.stepIndex,
        });
    }

    // =========================================
    // RJ 計算エンジン
    // =========================================

    _calculateRj(tabId) {
        const s = this.rjState[tabId];
        const fps = this.vp.getFps();
        const reps = [];
        const isSingleLeg = (tabId === 'rj_right' || tabId === 'rj_left');

        for (let i = 0; i < s.reps; i++) {
            const ct = (s.toeoffs[i] - s.touchdowns[i]) / fps;
            const ft = (s.touchdowns[i + 1] - s.toeoffs[i]) / fps;
            const heightM = 9.81 * ft * ft / 8;
            const heightCm = heightM * 100;
            const rjIndex = heightM / ct;
            reps.push({ ct, ft, heightCm, rjIndex });
        }

        const rjValues = reps.map(r => r.rjIndex);
        const rjMean = rjValues.reduce((a, b) => a + b, 0) / rjValues.length;
        const rjMax = Math.max(...rjValues);
        const rjSd = Math.sqrt(rjValues.reduce((sum, v) => sum + Math.pow(v - rjMean, 2), 0) / rjValues.length);

        const warnings = this._validateRj(tabId, s, fps, reps, isSingleLeg);
        const hasFrameErrors = warnings.some(w => w.type === 'error');

        if (tabId === 'rj_right' || tabId === 'rj_left') {
            this.lastRjResult[tabId] = hasFrameErrors ? null : rjMean;
        }
        let asymmetry = null;
        let asymmetryGrade = null;
        let asymmetryTrainingRecs = [];
        if (!hasFrameErrors && isSingleLeg && this.lastRjResult.rj_right !== null && this.lastRjResult.rj_left !== null) {
            const rAvg = this.lastRjResult.rj_right;
            const lAvg = this.lastRjResult.rj_left;
            asymmetry = Math.abs(rAvg - lAvg) / Math.max(rAvg, lAvg) * 100;
            asymmetryGrade = this._getLrDiffGrade(asymmetry);
            asymmetryTrainingRecs = this._getLrDiffTrainingRecs(asymmetryGrade.grade);
        }

        let gradeInfo = null;
        let trainingRecs = [];
        if (!hasFrameErrors) {
            gradeInfo = this._getGrade(tabId, rjMean);
            trainingRecs = this._getTrainingRecs(tabId, gradeInfo.grade);
        }
        const result = {
            reps, rjMean, rjMax, rjSd, repCount: s.reps, warnings, asymmetry, asymmetryGrade, asymmetryTrainingRecs, isSingleLeg,
            gradeInfo, trainingRecs, tabId, hasFrameErrors,
        };
        this.lastResults[tabId] = result;
        this._showRjResult(tabId, result);
    }

    _validateRj(tabId, s, fps, reps, isSingleLeg) {
        const warnings = [];
        for (let i = 0; i < s.reps; i++) {
            if (s.toeoffs[i] <= s.touchdowns[i]) {
                warnings.push({ type: 'error', text: `反復${i + 1}: TO${i + 1} が TD${i + 1} より前です` });
            }
            if (s.touchdowns[i + 1] <= s.toeoffs[i]) {
                warnings.push({ type: 'error', text: `反復${i + 1}: TD${i + 2} が TO${i + 1} より前です` });
            }
        }
        for (let i = 0; i < reps.length; i++) {
            const r = reps[i];
            if (isSingleLeg) {
                if (r.rjIndex < 0.05 || r.rjIndex > 1.5) warnings.push({ type: 'warning', text: `反復${i + 1}: RJ (${r.rjIndex.toFixed(2)}) が通常範囲外` });
            } else {
                if (r.rjIndex < 0.2 || r.rjIndex > 3.5) warnings.push({ type: 'warning', text: `反復${i + 1}: RJ (${r.rjIndex.toFixed(2)}) が通常範囲外` });
            }
            if (r.ct < 0.050 || r.ct > 0.400) warnings.push({ type: 'warning', text: `反復${i + 1}: CT (${r.ct.toFixed(3)}s) が通常範囲外` });
        }
        return warnings;
    }

    // =========================================
    // RJ 結果表示
    // =========================================

    _showRjResult(tabId, result) {
        const container = document.getElementById(`${tabId}-result`);
        const content = document.getElementById(`${tabId}-result-content`);
        const ratingSection = document.getElementById(`${tabId}-rating-section`);

        const criteria = this._getCriteria(tabId);
        const modeSuffix = tabId === 'rj_right' ? '（右）' : tabId === 'rj_left' ? '（左）' : '';

        if (result.hasFrameErrors || !result.gradeInfo) {
            ratingSection.innerHTML = `
                <div class="rating-mode-label">${criteria.label}${modeSuffix}</div>
                <div class="alert alert--error" style="margin-top:8px;">フレーム順序に誤りがあるため、評価・グラフは表示していません。Undo で修正して再度登録してください。</div>
            `;
            const warningHTML = result.warnings.map(w =>
                `<div class="alert alert--${w.type === 'error' ? 'error' : 'warning'}">${w.type === 'error' ? '❌' : '⚠️'} ${w.text}</div>`
            ).join('');
            content.innerHTML = warningHTML;
            const chartContainer = document.getElementById(`${tabId}-chart-container`);
            if (chartContainer) chartContainer.classList.add('hidden');
            container.classList.remove('hidden');
            container.scrollIntoView({ behavior: 'smooth' });
            return;
        }

        const gc = GRADE_COLORS[result.gradeInfo.grade];

        ratingSection.innerHTML = `
            <div class="rating-mode-label">${criteria.label}${modeSuffix}</div>
            <div class="rating-overall">
                <div class="rating-badge-large" style="background:${gc.bg};color:${gc.text};box-shadow:0 0 24px ${gc.glow};">
                    ${result.gradeInfo.grade}
                </div>
                <div class="rating-overall-label">${result.gradeInfo.label}</div>
            </div>
            <div class="training-section">
                <div class="training-title">推奨トレーニング（${GRADE_LOAD_LEVEL[result.gradeInfo.grade] || '基礎'}）</div>
                <div class="training-tags">
                    ${this._renderTrainingTags(result.trainingRecs, result.gradeInfo.grade)}
                </div>
            </div>
        `;

        let warningHTML = result.warnings.map(w =>
            `<div class="alert alert--${w.type === 'error' ? 'error' : 'warning'}">${w.type === 'error' ? '❌' : '⚠️'} ${w.text}</div>`
        ).join('');

        let asymmetryHTML = '';
        if (result.asymmetry !== null && result.asymmetryGrade) {
            const asymColor = result.asymmetry > 15 ? 'var(--color-warning)' : result.asymmetry > 10 ? 'var(--color-primary)' : 'var(--color-success)';
            const agc = GRADE_COLORS[result.asymmetryGrade.grade];
            asymmetryHTML = `
                <div class="stats-grid" style="grid-template-columns:1fr;margin-top:8px;">
                    <div class="stat-card" style="border:1px solid rgba(87,176,255,0.2);">
                        <div class="stat-card-label">左右差 <span class="help-btn" onclick="jumpHelp('asymmetry')">?</span></div>
                        <div class="stat-card-value" style="color:${asymColor};">${result.asymmetry.toFixed(1)}%</div>
                        <div style="margin-top:14px;padding-top:14px;border-top:1px solid rgba(87,176,255,0.15);">
                            <div style="font-size:0.7rem;font-weight:700;color:var(--color-text-sub);margin-bottom:10px;text-transform:uppercase;letter-spacing:0.08em;">左右差の評価（低いほど良い）</div>
                            <div class="rating-overall" style="margin-bottom:0;align-items:center;gap:12px;">
                                <div class="rating-badge-large" style="min-width:52px;height:52px;font-size:1.35rem;line-height:52px;padding:0;text-align:center;background:${agc.bg};color:${agc.text};box-shadow:0 0 18px ${agc.glow};">
                                    ${result.asymmetryGrade.grade}
                                </div>
                                <div class="rating-overall-label" style="margin:0;text-align:left;">${result.asymmetryGrade.desc}</div>
                            </div>
                            <div class="training-section" style="margin-top:14px;">
                                <div class="training-title">左右差に基づく推奨（${GRADE_LOAD_LEVEL[result.asymmetryGrade.grade] || '基礎'}）</div>
                                <div class="training-tags">
                                    ${this._renderTrainingTags(result.asymmetryTrainingRecs, result.asymmetryGrade.grade)}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>`;
        }

        let repsTableHTML = result.reps.map((r, i) => `
            <tr>
                <td style="color:var(--color-text-sub);font-weight:700;">${i + 1}</td>
                <td>${r.ct.toFixed(3)}</td>
                <td>${r.ft.toFixed(3)}</td>
                <td>${r.heightCm.toFixed(1)}</td>
                <td style="color:var(--color-secondary);font-weight:700;">${r.rjIndex.toFixed(2)}</td>
            </tr>
        `).join('');

        content.innerHTML = `
            <div class="result-main">${result.rjMean.toFixed(2)} <span class="result-unit">バネ指数 <span class="help-btn" onclick="jumpHelp('rjIndex')">?</span></span></div>
            <div class="stats-grid">
                <div class="stat-card"><div class="stat-card-label">バネ最高 <span class="help-btn" onclick="jumpHelp('rjMax')">?</span></div><div class="stat-card-value">${result.rjMax.toFixed(2)}</div></div>
                <div class="stat-card"><div class="stat-card-label">ばらつき <span class="help-btn" onclick="jumpHelp('rjSd')">?</span></div><div class="stat-card-value">${result.rjSd.toFixed(2)}</div></div>
                <div class="stat-card"><div class="stat-card-label">反復数 <span class="help-btn" onclick="jumpHelp('repCount')">?</span></div><div class="stat-card-value">${result.repCount}</div></div>
            </div>
            ${asymmetryHTML}
            <div style="margin-top:16px;">
                <div style="font-size:0.75rem;font-weight:700;color:var(--color-text-sub);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.1em;">各反復の詳細 <span class="help-btn" onclick="jumpHelp('rjDetail')">?</span></div>
                <div class="step-detail-table-wrapper">
                    <table class="step-detail-table">
                        <thead><tr><th>反復</th><th>CT (s)</th><th>FT (s)</th><th>H (cm)</th><th>バネ</th></tr></thead>
                        <tbody>${repsTableHTML}</tbody>
                    </table>
                </div>
            </div>
            ${warningHTML}
        `;

        const chartContainer = document.getElementById(`${tabId}-chart-container`);
        if (chartContainer) {
            if (!result.reps || result.reps.length === 0) {
                chartContainer.classList.add('hidden');
            } else {
                this._drawRjChart(tabId, result.reps);
                chartContainer.classList.remove('hidden');
            }
        }

        container.classList.remove('hidden');
        container.scrollIntoView({ behavior: 'smooth' });
    }

    _drawRjChart(tabId, reps) {
        const ctx = document.getElementById(`${tabId}-chart`);
        if (!ctx || typeof Chart === 'undefined') return;

        if (!window.jumpCharts) window.jumpCharts = {};
        if (window.jumpCharts[tabId]) {
            window.jumpCharts[tabId].destroy();
        }

        const labels = reps.map((_, i) => `${i + 1}反復`);
        const ctData = reps.map(r => r.ct);
        const ftData = reps.map(r => r.ft);

        window.jumpCharts[tabId] = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'CT (s)',
                        data: ctData,
                        backgroundColor: 'rgba(87, 176, 255, 0.6)',
                        borderColor: '#57b0ff',
                        borderWidth: 1,
                        yAxisID: 'y',
                        order: 2,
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
                        order: 1,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                color: '#e2e8f0',
                scales: {
                    x: {
                        ticks: { color: '#64748b' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    },
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'Time (s)', color: '#64748b' },
                        ticks: { color: '#64748b' },
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    },
                },
                plugins: {
                    legend: { labels: { color: '#e2e8f0' } },
                },
            },
        });
    }

    // =========================================
    // 性別変更時の再表示
    // =========================================

    _reShowResult(tabId) {
        const result = this.lastResults[tabId];
        if (!result) return;
        if (tabId === 'cmj' || tabId === 'cmj_arm') {
            result.gradeInfo = this._getGrade(tabId, result.heightCm);
            result.trainingRecs = this._getTrainingRecs(tabId, result.gradeInfo.grade);
            this._showCmjResult(tabId, result);
        } else {
            if (result.hasFrameErrors) {
                this._showRjResult(tabId, result);
                return;
            }
            result.gradeInfo = this._getGrade(tabId, result.rjMean);
            result.trainingRecs = this._getTrainingRecs(tabId, result.gradeInfo.grade);
            this._showRjResult(tabId, result);
        }
    }

    // =========================================
    // RJ UI更新
    // =========================================

    _updateRjUI(tabId) {
        const s = this.rjState[tabId];
        if (!s) return;

        const fps = this.vp.getFps();
        const totalEvents = 2 * s.reps + 1;
        const guide = document.getElementById(`${tabId}-guide`);
        const progress = document.getElementById(`${tabId}-progress`);
        const btnTD = document.getElementById(`${tabId}-btn-td`);
        const btnTO = document.getElementById(`${tabId}-btn-to`);
        const list = document.getElementById(`${tabId}-event-list`);
        const validation = document.getElementById(`${tabId}-validation`);

        if (!this.vp.isLoaded()) {
            guide.textContent = '動画を選択してからイベントを登録してください';
        } else if (s.waitingFor === 'td') {
            const tdNum = s.touchdowns.length + 1;
            guide.textContent = `TD ${tdNum} を登録してください（${s.stepIndex + 1}/${totalEvents}）`;
        } else if (s.waitingFor === 'to') {
            const toNum = s.toeoffs.length + 1;
            guide.textContent = `TO ${toNum} を登録してください（${s.stepIndex + 1}/${totalEvents}）`;
        } else {
            guide.textContent = '✅ 全イベント登録完了';
        }

        const completedReps = Math.min(s.toeoffs.length, s.reps);
        if (s.touchdowns.length > 0) {
            progress.classList.remove('hidden');
            progress.innerHTML = `<span class="rj-progress-label">反復: ${completedReps}/${s.reps}</span>
                <span class="rj-progress-bar"><span class="rj-progress-fill" style="width:${(completedReps / s.reps) * 100}%"></span></span>`;
        } else {
            progress.classList.add('hidden');
        }

        btnTD.disabled = s.waitingFor !== 'td';
        btnTO.disabled = s.waitingFor !== 'to';

        btnTD.classList.remove('event-btn--highlight', 'event-btn--td-highlight', 'event-btn--done');
        btnTO.classList.remove('event-btn--highlight', 'event-btn--to-highlight', 'event-btn--done');

        if (s.waitingFor === 'td') {
            btnTD.classList.add('event-btn--td-highlight');
        } else if (s.waitingFor === 'to') {
            btnTO.classList.add('event-btn--to-highlight');
        }

        list.innerHTML = '';
        const n = Math.min(s.touchdowns.length, s.toeoffs.length);
        for (let i = 0; i < n; i++) {
            const ct = (s.toeoffs[i] - s.touchdowns[i]) / fps;
            const hasNextTD = i + 1 < s.touchdowns.length;
            let repText = `反復${i + 1}: <span class="event-frame">TD${i + 1}=${s.touchdowns[i]}</span>, <span class="event-frame">TO${i + 1}=${s.toeoffs[i]}</span>`;
            if (hasNextTD) {
                const ft = (s.touchdowns[i + 1] - s.toeoffs[i]) / fps;
                const heightM = 9.81 * ft * ft / 8;
                const rjIndex = heightM / ct;
                repText += `, <span class="event-frame">TD${i + 2}=${s.touchdowns[i + 1]}</span>`;
                repText += `<br>  → <span class="event-computed">CT=${ct.toFixed(3)}s, FT=${ft.toFixed(3)}s, バネ=${rjIndex.toFixed(2)}</span>`;
            } else {
                repText += `<br>  → <span class="event-computed">CT=${ct.toFixed(3)}s</span> (次のTD待ち)`;
            }
            list.innerHTML += `<li>${repText}</li>`;
        }
        if (s.touchdowns.length > s.toeoffs.length) {
            const tdIdx = s.touchdowns.length;
            list.innerHTML += `<li><span class="event-frame">TD${tdIdx}=${s.touchdowns[tdIdx - 1]}</span> → TO待ち</li>`;
        }

        const errors = [];
        for (let i = 0; i < n; i++) {
            if (s.toeoffs[i] <= s.touchdowns[i]) errors.push({ type: 'error', text: `反復${i + 1}: TO が TD より前です` });
            if (i + 1 < s.touchdowns.length && s.touchdowns[i + 1] <= s.toeoffs[i]) errors.push({ type: 'error', text: `反復${i + 1}: 次のTD が TO より前です` });
        }
        validation.innerHTML = errors.map(e => `<div class="alert alert--error">❌ ${e.text}</div>`).join('');

        this._updateJumpFloatingBar();
    }

    // =========================================
    // フローティング登録バー
    // =========================================

    _updateJumpFloatingBar() {
        const bar = document.getElementById('jmp-floating-bar');
        const label = document.getElementById('jmp-float-label');
        const count = document.getElementById('jmp-float-count');
        const btns = document.getElementById('jmp-float-btns');
        if (!bar) return;

        const activeTab = this.activeTab;
        const isCmj = (activeTab === 'cmj' || activeTab === 'cmj_arm');
        const isRj = (activeTab === 'rj' || activeTab === 'rj_right' || activeTab === 'rj_left');

        if (isCmj) {
            const s = this.state[activeTab];
            if (!s || !this.vp.isLoaded() || s.waitingFor === 'done') {
                bar.classList.remove('active');
                return;
            }
            bar.classList.add('active');
            if (s.waitingFor === 'takeoff') {
                label.textContent = '👆 離地を登録';
                label.style.color = '#22d3ee';
                count.textContent = '';
            } else {
                label.textContent = '👇 着地を登録';
                label.style.color = '#fbbf24';
                count.textContent = '';
            }
            btns.innerHTML = `
                <button class="ct-float-btn ct-float-btn--to" ${s.waitingFor !== 'takeoff' ? 'disabled' : ''}
                    onclick="jumpApp.registerEvent('${activeTab}','takeoff')">離地</button>
                <button class="ct-float-btn ct-float-btn--td" ${s.waitingFor !== 'landing' ? 'disabled' : ''}
                    onclick="jumpApp.registerEvent('${activeTab}','landing')">着地</button>
                <button class="ct-float-btn ct-float-btn--undo"
                    onclick="jumpApp.undo('${activeTab}')">戻す</button>`;
        } else if (isRj) {
            const s = this.rjState[activeTab];
            if (!s || !this.vp.isLoaded() || s.waitingFor === 'done') {
                bar.classList.remove('active');
                return;
            }
            bar.classList.add('active');
            const totalEvents = 2 * s.reps + 1;
            const completedReps = Math.min(s.toeoffs.length, s.reps);
            count.textContent = `${completedReps}/${s.reps}反復`;
            if (s.waitingFor === 'td') {
                label.textContent = `👇 着地${s.touchdowns.length + 1}を登録`;
                label.style.color = '#fbbf24';
            } else {
                label.textContent = `👆 離地${s.toeoffs.length + 1}を登録`;
                label.style.color = '#22d3ee';
            }
            btns.innerHTML = `
                <button class="ct-float-btn ct-float-btn--td" ${s.waitingFor !== 'td' ? 'disabled' : ''}
                    onclick="jumpApp.registerRjEvent('${activeTab}','td')">着地</button>
                <button class="ct-float-btn ct-float-btn--to" ${s.waitingFor !== 'to' ? 'disabled' : ''}
                    onclick="jumpApp.registerRjEvent('${activeTab}','to')">離地</button>
                <button class="ct-float-btn ct-float-btn--undo"
                    onclick="jumpApp.undoRj('${activeTab}')">戻す</button>`;
        } else {
            bar.classList.remove('active');
        }
    }

    // =========================================
    // スプレッドシートエクスポート
    // =========================================

    exportToSpreadsheet(tabId) {
        const result = this.lastResults[tabId];
        if (!result) return;
        if (result.hasFrameErrors) return;

        const criteria = this._getCriteria(tabId);
        const genderLabel = GENDER_LABELS[this.gender];
        const now = new Date().toLocaleString('ja-JP');
        const tab = '\t';
        const nl = '\n';
        let tsv = '';

        tsv += `Jump Performance 評価レポート${nl}`;
        tsv += `種目${tab}${criteria.label}${tabId === 'rj_right' ? '（右）' : tabId === 'rj_left' ? '（左）' : ''}${nl}`;
        tsv += `性別${tab}${genderLabel}${nl}`;
        tsv += `計測日時${tab}${now}${nl}`;
        tsv += nl;

        const isCmj = (tabId === 'cmj' || tabId === 'cmj_arm');

        tsv += `=== 計測結果 ===${nl}`;
        if (isCmj) {
            tsv += `項目${tab}値${tab}評価${tab}レベル${nl}`;
            tsv += `跳躍高${tab}${result.heightCm.toFixed(1)} cm${tab}${result.gradeInfo.grade}${tab}${result.gradeInfo.label}${nl}`;
            tsv += `滞空時間${tab}${result.ft.toFixed(3)} s${tab}${tab}${nl}`;
        } else {
            tsv += `項目${tab}値${tab}評価${tab}レベル${nl}`;
            tsv += `バネ指数(平均)${tab}${result.rjMean.toFixed(2)}${tab}${result.gradeInfo.grade}${tab}${result.gradeInfo.label}${nl}`;
            tsv += `バネ指数(最高)${tab}${result.rjMax.toFixed(2)}${tab}${tab}${nl}`;
            tsv += `ばらつき${tab}${result.rjSd.toFixed(2)}${tab}${tab}${nl}`;
            tsv += `反復数${tab}${result.repCount}${tab}${tab}${nl}`;
            if (result.asymmetry !== null && result.asymmetryGrade) {
                const asymTrain = result.asymmetryTrainingRecs.map(k => this._formatTrainingLabel(k, result.asymmetryGrade.grade)).join('、');
                tsv += `左右差${tab}${result.asymmetry.toFixed(1)}%${tab}${result.asymmetryGrade.grade}${tab}${result.asymmetryGrade.desc}${nl}`;
                tsv += `左右差_負荷${tab}${GRADE_LOAD_LEVEL[result.asymmetryGrade.grade] || '基礎'}${nl}`;
                tsv += `左右差_推奨トレーニング${tab}${asymTrain}${tab}${tab}${nl}`;
            }
        }
        tsv += nl;

        tsv += `=== 評価基準表（${genderLabel}） ===${nl}`;
        tsv += `評価${tab}基準${tab}レベル名${nl}`;
        for (const c of criteria.metric) {
            tsv += `${c.grade}${tab}${c.desc}${tab}${c.label}${nl}`;
        }
        tsv += nl;

        if (!isCmj && result.reps) {
            tsv += `=== 各反復詳細 ===${nl}`;
            tsv += `反復${tab}CT (s)${tab}FT (s)${tab}H (cm)${tab}バネ${nl}`;
            for (let i = 0; i < result.reps.length; i++) {
                const r = result.reps[i];
                tsv += `${i + 1}${tab}${r.ct.toFixed(3)}${tab}${r.ft.toFixed(3)}${tab}${r.heightCm.toFixed(1)}${tab}${r.rjIndex.toFixed(2)}${nl}`;
            }
            tsv += nl;
        }

        const trainingLabels = result.trainingRecs.map(k => this._formatTrainingLabel(k, result.gradeInfo.grade)).join('、');
        tsv += `=== 推奨トレーニング ===${nl}`;
        tsv += `評価${tab}${result.gradeInfo.grade}${nl}`;
        tsv += `負荷レベル${tab}${GRADE_LOAD_LEVEL[result.gradeInfo.grade] || '基礎'}${nl}`;
        tsv += `推奨中カテゴリ${tab}${trainingLabels}${nl}`;
        tsv += nl;

        const trainKey = this._getCriteriaKey(tabId);
        const trainMap = JUMP_TRAINING[trainKey];
        tsv += `=== トレーニングカテゴリ一覧（全グレード） ===${nl}`;
        tsv += `評価${tab}負荷${tab}推奨中カテゴリ${nl}`;
        for (const grade of ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G']) {
            tsv += `${grade}${tab}${GRADE_LOAD_LEVEL[grade]}${tab}${trainMap[grade].map(k => this._formatTrainingLabel(k, grade)).join('、')}${nl}`;
        }
        tsv += nl;

        tsv += `=== 連携用データ（他アプリ連動） ===${nl}`;
        if (isCmj) {
            tsv += `type${tab}gender${tab}grade${tab}load_level${tab}height_cm${tab}flight_time_s${tab}training${nl}`;
            tsv += `${tabId}${tab}${this.gender}${tab}${result.gradeInfo.grade}${tab}${GRADE_LOAD_LEVEL[result.gradeInfo.grade] || '基礎'}${tab}${result.heightCm.toFixed(1)}${tab}${result.ft.toFixed(3)}${tab}${trainingLabels}${nl}`;
        } else {
            tsv += `type${tab}gender${tab}grade${tab}load_level${tab}rj_mean${tab}rj_max${tab}rep_count${tab}training${nl}`;
            tsv += `${tabId}${tab}${this.gender}${tab}${result.gradeInfo.grade}${tab}${GRADE_LOAD_LEVEL[result.gradeInfo.grade] || '基礎'}${tab}${result.rjMean.toFixed(2)}${tab}${result.rjMax.toFixed(2)}${tab}${result.repCount}${tab}${trainingLabels}${nl}`;
        }

        navigator.clipboard.writeText(tsv).then(() => {
            this._showExportToast(tabId);
        }).catch(() => {
            const textarea = document.createElement('textarea');
            textarea.value = tsv;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            this._showExportToast(tabId);
        });
    }

    _showExportToast(tabId) {
        const toast = document.getElementById(`${tabId}-export-toast`);
        if (toast) {
            toast.classList.remove('hidden');
            setTimeout(() => toast.classList.add('hidden'), 2000);
        }
    }
}
