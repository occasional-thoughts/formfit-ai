import cv2
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import urllib.request
import os
import csv

RAW_DIR = "dataset/raw"
PROCESSED_CSV = "dataset/pose_dataset.csv"
MODEL_ASSET_PATH = "pose_landmarker_lite.task"
MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"

def download_model():
    if not os.path.exists(MODEL_ASSET_PATH):
        print(f"Downloading MediaPipe model to {MODEL_ASSET_PATH}...")
        urllib.request.urlretrieve(MODEL_URL, MODEL_ASSET_PATH)

def extract_features(video_path, exercise_id, label, writer, detector):
    cap = cv2.VideoCapture(video_path)
    count = 0
    
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret: break
        
        image_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=image_rgb)
        
        results = detector.detect(mp_image)
        
        if results.pose_landmarks and len(results.pose_landmarks) > 0:
            features = []
            for lm in results.pose_landmarks[0]:
                features.extend([lm.x, lm.y, lm.z, getattr(lm, 'visibility', 1.0)])
            writer.writerow([exercise_id, label] + features)
            count += 1
            if count >= 300: 
                break
                
    cap.release()
    return count

def main():
    download_model()
    
    base_options = python.BaseOptions(model_asset_path=MODEL_ASSET_PATH)
    options = vision.PoseLandmarkerOptions(
        base_options=base_options,
        output_segmentation_masks=False)
    detector = vision.PoseLandmarker.create_from_options(options)

    os.makedirs(os.path.dirname(PROCESSED_CSV), exist_ok=True)
    print(f"Starting MediaPipe dataset extraction... This may take a while depending on video count.")
    
    total_videos = 0
    total_frames = 0
    
    with open(PROCESSED_CSV, "w", newline="") as f:
        writer = csv.writer(f)
        dataset_base = "dataset"
        for folder in os.listdir(dataset_base):
            folder_path = os.path.join(dataset_base, folder)
            if not os.path.isdir(folder_path): continue
            if folder in ("processed", "__pycache__"): continue
            
            # Special case: The raw directory contains synthetic/fake squat error data
            if folder == "raw":
                for label in os.listdir(folder_path):
                    label_dir = os.path.join(folder_path, label)
                    if not os.path.isdir(label_dir): continue
                    
                    for vid in os.listdir(label_dir):
                        if vid.lower().endswith((".mp4", ".avi", ".mov")):
                            frames_extracted = extract_features(os.path.join(label_dir, vid), "squat", label, writer, detector)
                            total_videos += 1
                            total_frames += frames_extracted
            else:
                # Generalized Kaggle Data Folders (Push-up, Squat, Bench Press, etc.)
                exercise_id = folder.replace(" ", "_").replace("-", "_").lower()
                label = "perfect_form" # Assume generic dataset videos demonstrate perfectly acceptable form
                
                for vid in os.listdir(folder_path):
                    if vid.lower().endswith((".mp4", ".avi", ".mov")):
                        frames_extracted = extract_features(os.path.join(folder_path, vid), exercise_id, label, writer, detector)
                        total_videos += 1
                        total_frames += frames_extracted
                        
    print("\n--- PREPROCESSING COMPLETE ---")
    print(f"Total Videos Processed: {total_videos}")
    print(f"Total Pose Frames Extracted: {total_frames}")
    print(f"Dataset successfully saved to {PROCESSED_CSV}.")

if __name__ == "__main__":
    main()
