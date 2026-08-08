import pickle
import os
import numpy as np

MODEL_PATH = "model/model.pkl"
clf = None

def load_model():
    global clf
    if os.path.exists(MODEL_PATH):
        with open(MODEL_PATH, "rb") as f:
            clf = pickle.load(f)
        print("Model loaded successfully.")
        return True
    print("No model.pkl found.")
    return False

def predict_form(features):
    if clf is None:
        return {"error": "Model not loaded. Train it first."}
    
    # Expecting features to represent the flattened list of landmarks/angles
    try:
        data = np.array(features).reshape(1, -1)
        pred = clf.predict(data)[0]
        probs = clf.predict_proba(data)[0]
        confidence = float(np.max(probs))
        
        return {
            "prediction": str(pred),
            "confidence": confidence
        }
    except Exception as e:
        return {"error": str(e)}
