"""Writes src/data/proof/reviewguard-ranks.json, which ReviewGuard's
chart draws once the date is taken away: all 45,954 reviews in the order a model puts them,
from most genuine to most fake, cut into 112 equal columns, and how many
reviews in each column are marked fake.

    python scripts/proof/reviewguard-ranks.py <path to a ReviewGuard clone>

Needs that repo's requirements.txt. Both models are scored on businesses they
never saw in training:

    withoutDate   ReviewGuard (fusion), from the repo's saved per-review scores,
                  results/metrics/fold_scores.npz
    withProfiles  the behaviour model with business and reviewer profiles built
                  from every review and no labels. The repo saves only its
                  five-fold result (AUC 0.917), so this trains it again with the
                  repo's own code and seed, and stops if the result has moved.
"""

import json
import sys
from pathlib import Path

import numpy as np

repo = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(repo))

import pandas as pd  # noqa: E402
import torch  # noqa: E402
from sklearn.metrics import roc_auc_score  # noqa: E402
from sklearn.model_selection import StratifiedGroupKFold  # noqa: E402
from sklearn.preprocessing import StandardScaler  # noqa: E402
from src.behavior_featurizer import BehaviorFeaturizer  # noqa: E402
from src.run_real_experiments import DATA, METRICS_DIR, SEED, grouped_val_split, mlp_scores, train_mlp  # noqa: E402

COLUMNS = 112
OUT = Path("src/data/proof/reviewguard-ranks.json")


def fakes_by_rank(y, scores):
    order = np.argsort(scores, kind="stable")
    return [int(part.sum()) for part in np.array_split(y[order], COLUMNS)]


def profile_scores():
    np.random.seed(SEED)
    torch.manual_seed(SEED)
    df = pd.read_parquet(DATA).reset_index(drop=True)
    y, groups = df["label"].values, df["product_id"].values
    scores, aucs = np.zeros(len(df)), []
    for train, test in StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=SEED).split(df, y, groups):
        train_df = df.iloc[train]
        fit, val = grouped_val_split(train_df["label"].values, train_df["product_id"].values)
        features = BehaviorFeaturizer(transductive=True).fit(train_df.iloc[fit], corpus=df)
        scaler = StandardScaler()
        x_fit = scaler.fit_transform(features.transform(train_df.iloc[fit]).values)
        x_val = scaler.transform(features.transform(train_df.iloc[val]).values)
        x_test = scaler.transform(features.transform(df.iloc[test]).values)
        model, _ = train_mlp(x_fit, y[train][fit], x_val, y[train][val], hidden=(64, 32))
        scores[test] = mlp_scores(model, x_test)
        aucs.append(roc_auc_score(y[test], scores[test]))
    return y, scores, float(np.mean(aucs))


saved = np.load(METRICS_DIR / "fold_scores.npz")
published = json.loads((METRICS_DIR / "real_yelpchi_results_by_product_transductive.json").read_text().replace("NaN", "null"))
published = published["summary"]["Behavior-only MLP"]["auc_roc"]["mean"]
y, scores, auc = profile_scores()
if abs(auc - published) > 0.005:
    raise SystemExit(f"the re-run scored {auc:.3f}, the repo says {published:.3f}")

data = {
    "columns": COLUMNS,
    "sizes": [len(part) for part in np.array_split(y, COLUMNS)],
    "withoutDate": fakes_by_rank(saved["y_true"], saved["fusion"]),
    "withProfiles": fakes_by_rank(y, scores),
}
OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n")
print(f"re-run {auc:.4f}, published {published:.4f}")
