import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_score, recall_score
import pickle
import os

PROCESSED_CSV = "dataset/pose_dataset.csv"
MODEL_PATH = "model/model.pkl"

def train():
    if not os.path.exists(PROCESSED_CSV):
        print(f"Error: {PROCESSED_CSV} not found. Run preprocess.py first.")
        return
    
    df = pd.read_csv(PROCESSED_CSV, header=None)
    if len(df) < 5:
        print("Not enough data to train. Please collect more rows.")
        return
        
    labels = df.iloc[:, 1]
    features = df.iloc[:, 2:]
    
    print("\n--- DATASET STATISTICS ---")
    print(f"Total Sub-frames (Rows): {len(df)}")
    print("Class Distribution:")
    print(labels.value_counts().to_string())
    print("\n")
    
    print(f"Training RandomForest on {len(df)} 132-dimension vectors...")
    
    try:
        X_train, X_test, y_train, y_test = train_test_split(features, labels, test_size=0.2, random_state=42)
    except ValueError:
        X_train, X_test, y_train, y_test = features, features, labels, labels
        
    clf = RandomForestClassifier(n_estimators=100, random_state=42, class_weight='balanced')
    clf.fit(X_train, y_train)
    
    y_pred = clf.predict(X_test)
    
    acc = accuracy_score(y_test, y_pred)
    
    try:
        prec = precision_score(y_test, y_pred, average='macro', zero_division=0)
        rec = recall_score(y_test, y_pred, average='macro', zero_division=0)
    except Exception:
        prec, rec = 0, 0
        
    print(f"--- TRAINING RESULTS ---")
    print(f"Accuracy:  {acc*100:.1f}%")
    print(f"Precision: {prec*100:.1f}%")
    print(f"Recall:    {rec*100:.1f}%")
    
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
    with open(MODEL_PATH, "wb") as f:
        pickle.dump(clf, f)
        
    print(f"Model exported successfully to {MODEL_PATH}")

if __name__ == "__main__":
    train()
