import csv
import random
import os

DATASET_FILE = "dataset/data.csv"
os.makedirs("dataset", exist_ok=True)

def generate_synthetic_data():
    labels = ["perfect_form", "knees_caving", "hips_sagging", "flaring_elbows"]
    exercises = ["push_up", "squat", "plank"]
    
    print("Generating 500 rows of synthetic MediaPipe data...")
    
    with open(DATASET_FILE, "w", newline="") as f:
        writer = csv.writer(f)
        for _ in range(500):
            ex_id = random.choice(exercises)
            label = random.choice(labels)
            
            # MediaPipe outputs 33 landmarks, each with x, y, z, visibility (132 floats total)
            # x, y, z are usually bounded between -1.0 and 1.0 or 0.0 and 1.0. 
            # We will generate slight variations to simulate clusters
            
            base_val = labels.index(label) * 0.1 # Just to create separable features for the Random Forest
            
            features = []
            for _ in range(33 * 4):
                features.append(round(random.uniform(0.0, 1.0) + base_val, 4))
                
            row = [ex_id, label] + features
            writer.writerow(row)
            
    print(f"Successfully wrote synthetic dataset to {DATASET_FILE}!")

if __name__ == "__main__":
    generate_synthetic_data()
