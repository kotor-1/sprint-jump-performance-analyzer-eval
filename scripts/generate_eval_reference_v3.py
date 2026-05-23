#!/usr/bin/env python3
"""eval_dev_reference_v3.xlsx 生成（1シート統合版）"""

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# --- 中カテゴリマスタ ---
SUBCATEGORIES = [
    ("core_twist", "core", "体幹", "ねじれ"),
    ("core_posture", "core", "体幹", "姿勢維持"),
    ("core_lateral", "core", "体幹", "横ブレ"),
    ("max_rotation", "maxspeed", "最高速度", "回転"),
    ("max_propulsion", "maxspeed", "最高速度", "推進"),
    ("max_armswing", "maxspeed", "最高速度", "腕振り"),
    ("accel_start", "accel", "初速", "スタート"),
    ("accel_power", "accel", "初速", "力発揮"),
    ("injury_hip", "injury", "怪我予防", "股関節"),
    ("injury_shoulder", "injury", "怪我予防", "肩"),
    ("injury_lumbar", "injury", "怪我予防", "腰"),
    ("injury_knee", "injury", "怪我予防", "膝"),
    ("injury_foot", "injury", "怪我予防", "足"),
    ("cod_cutting", "cod", "方向転換", "切り返し"),
    ("cod_decel", "cod", "方向転換", "減速"),
    ("movement_rom", "movement", "身体操作", "可動域"),
    ("movement_coord", "movement", "身体操作", "連動"),
]

SUB_LABEL = {k: label for k, _, _, label in SUBCATEGORIES}
SUB_PARENT = {k: parent for k, parent, _, _ in SUBCATEGORIES}
SUB_PARENT_LABEL = {k: plabel for k, _, plabel, _ in SUBCATEGORIES}

GRADE_LOAD = {
    "S": "上級", "A": "上級", "B": "上級",
    "C": "中級", "D": "中級",
    "E": "基礎", "F": "基礎", "G": "基礎",
}

# v2 大カテゴリ推奨（02_推奨トレーニング）
OLD_TRAINING = {
    "start10m": {
        "S": ["maxspeed", "cod", "decel"], "A": ["maxspeed", "cod", "decel"],
        "B": ["accel", "maxspeed", "cod"], "C": ["accel", "core", "maxspeed"],
        "D": ["accel", "core", "movement"], "E": ["core", "movement", "accel"],
        "F": ["core", "movement", "injury"], "G": ["core", "injury", "movement"],
    },
    "maxspeed": {
        "S": ["maxspeed", "cod", "decel"], "A": ["maxspeed", "cod", "decel"],
        "B": ["maxspeed", "accel", "cod"], "C": ["maxspeed", "core", "accel"],
        "D": ["maxspeed", "core", "movement"], "E": ["core", "maxspeed", "movement"],
        "F": ["core", "movement", "injury"], "G": ["core", "injury", "movement"],
    },
    "cmj": {
        "S": ["maxspeed", "cod", "decel"], "A": ["maxspeed", "cod", "accel"],
        "B": ["accel", "maxspeed", "core"], "C": ["accel", "core", "movement"],
        "D": ["core", "movement", "accel"], "E": ["core", "movement", "injury"],
        "F": ["core", "injury", "movement"], "G": ["core", "injury", "movement"],
    },
    "cmj_arm": {
        "S": ["maxspeed", "cod", "decel"], "A": ["maxspeed", "cod", "accel"],
        "B": ["accel", "maxspeed", "core"], "C": ["accel", "core", "movement"],
        "D": ["core", "movement", "accel"], "E": ["core", "movement", "injury"],
        "F": ["core", "injury", "movement"], "G": ["core", "injury", "movement"],
    },
    "cmj_diff": {
        "S": ["maxspeed", "cod", "decel"], "A": ["maxspeed", "cod", "accel"],
        "B": ["accel", "maxspeed", "core"], "C": ["accel", "core", "movement"],
        "D": ["core", "movement", "accel"], "E": ["core", "movement", "injury"],
        "F": ["core", "movement", "injury"], "G": ["core", "injury", "movement"],
    },
    "rj": {
        "S": ["maxspeed", "cod", "decel"], "A": ["maxspeed", "cod", "accel"],
        "B": ["maxspeed", "accel", "core"], "C": ["accel", "core", "movement"],
        "D": ["core", "movement", "injury"], "E": ["core", "movement", "injury"],
        "F": ["core", "injury", "movement"], "G": ["core", "injury", "movement"],
    },
    "rj_single": {
        "S": ["cod", "maxspeed", "decel"], "A": ["cod", "maxspeed", "accel"],
        "B": ["cod", "accel", "core"], "C": ["core", "accel", "injury"],
        "D": ["core", "injury", "movement"], "E": ["injury", "core", "movement"],
        "F": ["injury", "core", "movement"], "G": ["injury", "core", "movement"],
    },
    "lr_diff": {
        "S": ["cod", "maxspeed", "accel"], "A": ["cod", "maxspeed", "accel"],
        "B": ["cod", "core", "accel"], "C": ["injury", "core", "movement"],
        "D": ["injury", "core", "movement"], "E": ["injury", "core", "movement"],
        "F": ["injury", "core", "movement"], "G": ["injury", "core", "movement"],
    },
}

# 大カテゴリ → 中カテゴリ候補（metric_key 別）
EXPAND_MAP = {
    "core": ["core_posture", "core_twist", "core_lateral"],
    "maxspeed": ["max_propulsion", "max_rotation", "max_armswing"],
    "accel": ["accel_power", "accel_start"],
    "injury": ["injury_hip", "injury_knee", "injury_foot"],
    "cod": ["cod_cutting"],
    "decel": ["cod_decel"],
    "movement": ["movement_rom", "movement_coord"],
}

METRIC_EXPAND = {
    "start10m": {
        "accel": ["accel_start", "accel_power"],
        "maxspeed": ["max_propulsion", "max_rotation", "max_armswing"],
    },
    "maxspeed": {
        "accel": ["accel_power", "accel_start"],
        "maxspeed": ["max_propulsion", "max_rotation", "max_armswing"],
    },
    "cmj_arm": {
        "maxspeed": ["max_armswing", "max_propulsion", "max_rotation"],
    },
    "cmj_diff": {
        "maxspeed": ["max_armswing", "max_propulsion", "max_rotation"],
        "movement": ["movement_coord", "movement_rom"],
        "core": ["core_twist", "core_posture", "core_lateral"],
    },
    "rj_single": {
        "injury": ["injury_hip", "injury_knee", "injury_foot"],
        "movement": ["movement_rom", "movement_coord"],
    },
    "lr_diff": {
        "injury": ["injury_hip", "injury_knee", "injury_lumbar"],
        "movement": ["movement_coord", "movement_rom"],
        "core": ["core_twist", "core_posture", "core_lateral"],
    },
}


def expand_old(metric_key, old_keys):
    """大カテゴリ3件 → 中カテゴリ3件"""
    counters = {}
    result = []
    overrides = METRIC_EXPAND.get(metric_key, {})
    for old in old_keys:
        pool = overrides.get(old, EXPAND_MAP[old])
        idx = counters.get(old, 0)
        sub = pool[idx % len(pool)]
        counters[old] = idx + 1
        result.append(sub)
    return result


NEW_TRAINING = {
    mk: {g: expand_old(mk, keys) for g, keys in grades.items()}
    for mk, grades in OLD_TRAINING.items()
}

# Sprint CT 閾値（JS準拠・xlsx v2未収載分）
CT_CRITERIA = [
    ("start10m_ct", "10mスタート CT平均", "s", "male", "S", "<=", 0.120, "≤0.120s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "A", "<=", 0.135, "0.121–0.135s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "B", "<=", 0.150, "0.136–0.150s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "C", "<=", 0.170, "0.151–0.170s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "D", "<=", 0.190, "0.171–0.190s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "E", "<=", 0.210, "0.191–0.210s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "F", "<=", 0.235, "0.211–0.235s"),
    ("start10m_ct", "10mスタート CT平均", "s", "male", "G", ">", 0.235, ">0.235s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "S", "<=", 0.130, "≤0.130s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "A", "<=", 0.145, "0.131–0.145s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "B", "<=", 0.165, "0.146–0.165s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "C", "<=", 0.185, "0.166–0.185s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "D", "<=", 0.205, "0.186–0.205s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "E", "<=", 0.225, "0.206–0.225s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "F", "<=", 0.250, "0.226–0.250s"),
    ("start10m_ct", "10mスタート CT平均", "s", "female", "G", ">", 0.250, ">0.250s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "S", "<=", 0.080, "≤0.080s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "A", "<=", 0.088, "0.081–0.088s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "B", "<=", 0.095, "0.089–0.095s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "C", "<=", 0.108, "0.096–0.108s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "D", "<=", 0.120, "0.109–0.120s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "E", "<=", 0.135, "0.121–0.135s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "F", "<=", 0.150, "0.136–0.150s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "male", "G", ">", 0.150, ">0.150s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "S", "<=", 0.085, "≤0.085s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "A", "<=", 0.095, "0.086–0.095s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "B", "<=", 0.105, "0.096–0.105s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "C", "<=", 0.118, "0.106–0.118s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "D", "<=", 0.130, "0.119–0.130s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "E", "<=", 0.145, "0.131–0.145s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "F", "<=", 0.160, "0.146–0.160s"),
    ("maxspeed_ct", "10m最高速度 CT平均", "s", "female", "G", ">", 0.160, ">0.160s"),
]

HEADER_FILL = PatternFill("solid", fgColor="1F4E79")
HEADER_FONT = Font(bold=True, color="FFFFFF")
SECTION_FILL = PatternFill("solid", fgColor="D9E2F3")
SECTION_FONT = Font(bold=True, size=12)


def write_section_title(ws, row, title):
    ws.cell(row, 1, title).font = SECTION_FONT
    ws.cell(row, 1).fill = SECTION_FILL
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=12)
    return row + 2


def write_header(ws, row, headers):
    for col, h in enumerate(headers, 1):
        c = ws.cell(row, col, h)
        c.font = HEADER_FONT
        c.fill = HEADER_FILL
        c.alignment = Alignment(horizontal="center")
    return row + 1


def load_v2_thresholds():
    wb = openpyxl.load_workbook(ROOT / "eval_dev_reference_v2.xlsx", data_only=True)
    ws = wb["01_評価閾値"]
    rows = []
    for r in ws.iter_rows(min_row=3, values_only=True):
        if r[0]:
            rows.append(r)
    return rows


def build_workbook():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "マスタ"
    row = 1

    # --- 中カテゴリマスタ ---
    row = write_section_title(ws, row, "【1】中カテゴリマスタ")
    row = write_header(ws, row, ["sub_key", "parent_key", "parent_label", "sub_label"])
    for sub_key, parent_key, parent_label, sub_label in SUBCATEGORIES:
        ws.append([sub_key, parent_key, parent_label, sub_label])
        row += 1
    row += 1

    # --- 負荷レベル ---
    row = write_section_title(ws, row, "【2】評価→トレーニング負荷レベル")
    row = write_header(ws, row, ["grade", "load_level", "説明"])
    load_desc = {
        "S": "S/A/B＝上級トレーニングを推奨",
        "A": "S/A/B＝上級トレーニングを推奨",
        "B": "S/A/B＝上級トレーニングを推奨",
        "C": "C/D＝中級トレーニングを推奨",
        "D": "C/D＝中級トレーニングを推奨",
        "E": "E/F/G＝基礎トレーニングを推奨",
        "F": "E/F/G＝基礎トレーニングを推奨",
        "G": "E/F/G＝基礎トレーニングを推奨",
    }
    for g in "SABCDEFG":
        ws.append([g, GRADE_LOAD[g], load_desc[g]])
        row += 1
    row += 1

    # --- 評価閾値 ---
    row = write_section_title(ws, row, "【3】評価閾値（数値→S〜G）")
    row = write_header(ws, row, [
        "metric_key", "metric_name", "unit", "gender", "grade",
        "threshold_operator", "threshold_value", "grade_label", "range_desc",
    ])
    v2_rows = load_v2_thresholds()
    for r in v2_rows:
        ws.append(list(r) + [None])
        row += 1
    for r in CT_CRITERIA:
        ws.append(list(r) + [r[7]])
        row += 1
    row += 1

    # --- 推奨トレーニング ---
    row = write_section_title(ws, row, "【4】推奨トレーニング（評価→中カテゴリ×負荷）")
    row = write_header(ws, row, [
        "metric_key", "grade", "load_level",
        "priority1_key", "priority1_label", "priority1_parent",
        "priority2_key", "priority2_label", "priority2_parent",
        "priority3_key", "priority3_label", "priority3_parent",
    ])
    metric_names = {
        "start10m": "10mスタート速度", "maxspeed": "10m最高速度",
        "cmj": "CMJ", "cmj_arm": "CMJ腕振り", "cmj_diff": "CMJ腕振り効果",
        "rj": "RJ指数", "rj_single": "片足RJ", "lr_diff": "片足RJ左右差",
    }
    for mk, grades in NEW_TRAINING.items():
        for g, subs in grades.items():
            p1, p2, p3 = subs
            ws.append([
                mk, g, GRADE_LOAD[g],
                p1, SUB_LABEL[p1], SUB_PARENT_LABEL[p1],
                p2, SUB_LABEL[p2], SUB_PARENT_LABEL[p2],
                p3, SUB_LABEL[p3], SUB_PARENT_LABEL[p3],
            ])
            row += 1
    row += 1

    # --- 年代係数 ---
    row = write_section_title(ws, row, "【5】年代係数")
    row = write_header(ws, row, ["metric_key", "小学生係数", "中学生係数", "高校生係数", "正規化式", "備考"])
    age_rows = [
        ("start10m", 0.72, 0.88, 1.00, "normalized = rawValue / 係数", "加速力"),
        ("maxspeed", 0.72, 0.88, 1.00, "normalized = rawValue / 係数", "start10mと同係数"),
        ("cmj", 0.68, 0.84, 1.00, "normalized = rawValue / 係数", "下肢パワー"),
        ("cmj_arm", 0.68, 0.84, 1.00, "normalized = rawValue / 係数", "cmjと同係数"),
        ("cmj_diff", 0.70, 0.86, 1.00, "normalized = rawValue / 係数", "上肢協調"),
        ("rj", 0.62, 0.80, 1.00, "normalized = rawValue / 係数", "反応力・剛性"),
        ("rj_single", 0.62, 0.80, 1.00, "normalized = rawValue / 係数", "rjと同係数"),
        ("lr_diff", 1.00, 1.00, 1.00, "normalized = rawValue / 係数", "左右差%は年代補正なし"),
    ]
    for r in age_rows:
        ws.append(list(r))
    row += len(age_rows) + 1

    # --- v3変更点 ---
    row = write_section_title(ws, row, "【6】v3変更点")
    row = write_header(ws, row, ["項目", "変更内容"])
    changes = [
        ("トレーニングカテゴリ", "大カテゴリ7種 → 中カテゴリ17種に細分化"),
        ("減速", "独立大カテゴリから「方向転換」中カテゴリへ統合"),
        ("身体操作性", "名称を「身体操作」に統一"),
        ("負荷レベル", "S/A/B=上級、C/D=中級、E/F/G=基礎を新設"),
        ("Sprint CT", "評価閾値シートに start10m_ct / maxspeed_ct を追加"),
    ]
    for c in changes:
        ws.append(list(c))

    for col_idx in range(1, ws.max_column + 1):
        max_len = 0
        col_letter = openpyxl.utils.get_column_letter(col_idx)
        for row_idx in range(1, ws.max_row + 1):
            val = ws.cell(row_idx, col_idx).value
            if val:
                max_len = max(max_len, len(str(val)))
        ws.column_dimensions[col_letter].width = min(max_len + 2, 40)

    out = ROOT / "eval_dev_reference_v3.xlsx"
    wb.save(out)
    print(f"Saved: {out}")
    return NEW_TRAINING


if __name__ == "__main__":
    build_workbook()
