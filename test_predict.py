import requests
import json
import pandas as pd

# Let's load one 'hips_sagging' row from dataset to test the backend
df = pd.read_csv("backend/dataset/pose_dataset.csv", header=None)
bad_row = df[df[1] == "hips_sagging"].iloc[0]
features = bad_row[2:].tolist()

req = {
    "exercise_id": bad_row[0],
    "features": features
}

res = requests.post("http://localhost:8000/predict", json=req)
print("Requesting with an ACTUAL 'hips_sagging' row from training data...")
print("Backend replied:", res.json())
