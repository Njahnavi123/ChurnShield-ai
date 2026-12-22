"""
ChurnShield AI - train_model.py
Generates a synthetic SaaS churn dataset, trains 3 approaches on the same
80/20 stratified split, and saves:
  - saas_churn_tickets.csv
  - hybrid_churn_model.pkl
  - metrics.json
Run:  python train_model.py
"""
import json
import re
import numpy as np
import pandas as pd
import joblib
from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import (accuracy_score, precision_score, recall_score,
                             f1_score, roc_auc_score, confusion_matrix)
from xgboost import XGBClassifier

SEED = 42
N = 2000
rng = np.random.default_rng(SEED)

# ---------------------------------------------------------------- text bank
ANGRY = [
    "This is the worst service ever, I want a refund immediately or I will cancel",
    "You double charged me again. Refund me now, I am switching to a competitor",
    "Third outage this month and nobody replies. I am done, cancel my account",
    "I feel completely locked in and ignored. Unacceptable support, escalate this now",
    "Billing keeps failing and your team blames me. Absolutely furious, fix it today",
    "Our dashboard has been down for hours and we are losing money. Very angry",
    "Nobody has answered my ticket for days. This is ridiculous and I want a refund",
    "I was promised a credit for the downtime and never got it. Last warning",
]
SILENT = [  # polite, few obvious keywords, but real churn signals
    "Hi team, could you tell me how to export all our data to CSV?",
    "We are reviewing our budget, what would downgrading to a lower plan look like?",
    "Is there a way to remove extra seats from our subscription? Thanks",
    "Just checking how to close the workspace and download our archives",
    "Do you offer any discount on annual billing? Our finance team is asking",
    "Can you share the contract end date and notice period? Just curious",
    "We have been evaluating other tools for reporting, can you send our usage history?",
    "Could you confirm how to transfer our projects to another provider's format?",
]
NORMAL = [
    "How do I add a new team member to my workspace?",
    "Where can I find the API documentation for webhooks?",
    "Can you help me set up single sign-on for our team?",
    "I would like to cancel a scheduled report, how do I do that?",
    "Great product! Is there a keyboard shortcut for switching projects?",
    "How do I change the language in my dashboard settings?",
    "Please explain how the new reporting filters work",
    "Is the mobile app available for Android tablets?",
]
BANK = {"angry": ANGRY, "silent": SILENT, "normal": NORMAL}
SENT_RANGE = {"angry": (0.65, 0.99), "silent": (0.25, 0.60), "normal": (0.05, 0.40)}


def sigmoid(x):
    return 1 / (1 + np.exp(-x))


def make_dataset(n=N):
    tenure = rng.integers(1, 61, n)
    plan = rng.choice(["Basic", "Pro", "Enterprise"], n, p=[0.45, 0.40, 0.15])
    base_price = {"Basic": 29, "Pro": 99, "Enterprise": 349}
    charges = np.round([base_price[p] * rng.uniform(0.85, 1.3) for p in plan], 2)
    failed = rng.poisson(0.6, n).clip(0, 6)
    tickets = rng.poisson(2.0, n).clip(0, 12)

    plan_eff = pd.Series(plan).map({"Basic": 0.4, "Pro": 0.0, "Enterprise": -0.5}).values
    logit_acct = -1.0 + 0.55 * failed + 0.18 * tickets - 0.035 * tenure + plan_eff
    p_acct = sigmoid(logit_acct)

    cats, texts, sent, churn = [], [], [], []
    for i in range(n):
        # higher account risk -> more likely to write angry / silent tickets
        pa = p_acct[i]
        probs = np.array([0.15 + 0.45 * pa, 0.12 + 0.28 * pa, 0.0])
        probs[2] = 1 - probs[:2].sum()
        cat = rng.choice(["angry", "silent", "normal"], p=probs)
        text = rng.choice(BANK[cat])
        # random noise words so TF-IDF is not trivially memorising templates
        if rng.random() < 0.3:
            text += rng.choice([" Thanks.", " Please advise.", " Regards, ops team.", " Urgent."])
        lo, hi = SENT_RANGE[cat]
        s = float(np.clip(rng.uniform(lo, hi) + rng.normal(0, 0.05), 0.05, 0.99))
        bonus = {"angry": 1.4, "silent": 1.2, "normal": -0.9}[cat]
        p = sigmoid(logit_acct[i] + bonus - 0.3)
        churn.append(int(rng.random() < p))
        cats.append(cat); texts.append(text); sent.append(round(s, 3))

    return pd.DataFrame({
        "tenure_months": tenure, "monthly_charges": charges,
        "failed_payments": failed, "support_tickets_30d": tickets,
        "plan_type": plan, "complaint_text": texts,
        "sentiment_urgency": sent, "churn": churn,
    })


# ------------------------------------------------------------- evaluation
def evaluate(y_true, y_pred, y_score):
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred).ravel()
    return {
        "accuracy": round(accuracy_score(y_true, y_pred), 4),
        "precision": round(precision_score(y_true, y_pred, zero_division=0), 4),
        "recall": round(recall_score(y_true, y_pred), 4),
        "f1_score": round(f1_score(y_true, y_pred), 4),
        "roc_auc": round(roc_auc_score(y_true, y_score), 4),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


KEYWORDS = ["cancel", "refund", "worst", "competitor", "locked"]


def keyword_rules(texts):
    pred = np.array([int(any(re.search(rf"\b{k}", t.lower()) for k in KEYWORDS)) for t in texts])
    hits = np.array([sum(bool(re.search(rf"\b{k}", t.lower())) for k in KEYWORDS) for t in texts])
    score = np.clip(hits / 3, 0, 1)  # crude score so ROC-AUC can be computed
    return pred, score


def xgb():
    return XGBClassifier(n_estimators=200, max_depth=4, learning_rate=0.08,
                         subsample=0.9, colsample_bytree=0.8,
                         eval_metric="logloss", random_state=SEED)


def main():
    df = make_dataset()
    df.to_csv("saas_churn_tickets.csv", index=False)
    print(f"Dataset: {len(df)} rows | churn rate {df.churn.mean():.1%}")

    num_tab = ["tenure_months", "monthly_charges", "failed_payments", "support_tickets_30d"]
    cat_tab = ["plan_type"]
    X, y = df.drop(columns="churn"), df["churn"]
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=SEED)

    metrics = {}

    # (1) Baseline keyword rules
    pred, score = keyword_rules(X_te["complaint_text"])
    metrics["baseline_keyword_rules"] = evaluate(y_te, pred, score)

    # (2) Tabular-only XGBoost
    tab_pre = ColumnTransformer([
        ("num", StandardScaler(), num_tab),
        ("cat", OneHotEncoder(handle_unknown="ignore"), cat_tab),
    ])
    tab_model = Pipeline([("pre", tab_pre), ("clf", xgb())])
    tab_model.fit(X_tr[num_tab + cat_tab], y_tr)
    p = tab_model.predict_proba(X_te[num_tab + cat_tab])[:, 1]
    metrics["tabular_only_ml"] = evaluate(y_te, (p >= 0.5).astype(int), p)

    # (3) Hybrid multimodal XGBoost (tabular + sentiment_urgency + TF-IDF)
    hyb_pre = ColumnTransformer([
        ("num", StandardScaler(), num_tab + ["sentiment_urgency"]),
        ("cat", OneHotEncoder(handle_unknown="ignore"), cat_tab),
        ("txt", TfidfVectorizer(max_features=300, ngram_range=(1, 2), stop_words="english"),
         "complaint_text"),
    ])
    hybrid = Pipeline([("pre", hyb_pre), ("clf", xgb())])
    hybrid.fit(X_tr, y_tr)
    p = hybrid.predict_proba(X_te)[:, 1]
    metrics["hybrid_multimodal_ml"] = evaluate(y_te, (p >= 0.5).astype(int), p)

    joblib.dump(hybrid, "hybrid_churn_model.pkl")
    metrics["meta"] = {"train_rows": len(X_tr), "test_rows": len(X_te),
                       "churn_rate": round(float(y.mean()), 4)}
    with open("metrics.json", "w") as f:
        json.dump(metrics, f, indent=2)

    print("\n{:<26}{:>9}{:>10}{:>8}{:>7}{:>9}".format("Model", "Acc", "Prec", "Rec", "F1", "AUC"))
    for k in ["baseline_keyword_rules", "tabular_only_ml", "hybrid_multimodal_ml"]:
        m = metrics[k]
        print("{:<26}{:>9}{:>10}{:>8}{:>7}{:>9}".format(
            k, m["accuracy"], m["precision"], m["recall"], m["f1_score"], m["roc_auc"]))
    print("\nSaved: saas_churn_tickets.csv, hybrid_churn_model.pkl, metrics.json")


if __name__ == "__main__":
    main()