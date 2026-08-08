from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
import csv
import os
import model

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATASET_FILE = "dataset/pose_dataset.csv"

class CollectRequest(BaseModel):
    exercise_id: str
    features: List[float]
    label: str

class PredictRequest(BaseModel):
    exercise_id: str
    features: List[float]

@app.on_event("startup")
def startup_event():
    os.makedirs(os.path.dirname(DATASET_FILE), exist_ok=True)
    model.load_model()

@app.post("/collect")
def collect_data(req: CollectRequest):
    row = [req.exercise_id, req.label] + req.features
    with open(DATASET_FILE, "a", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(row)
    return {"status": "success"}

@app.post("/predict")
def predict_data(req: PredictRequest):
    # Uses the loaded Scikit-Learn pipeline
    res = model.predict_form(req.features)
    return res
