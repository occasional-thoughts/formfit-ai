# FormFit AI - Interactive Fitness Trainer

FormFit AI is an intelligent fitness tracking web application that helps users perfect their exercise form in real-time. It uses MediaPipe Pose for client-side heuristic skeleton tracking paired with a Scikit-Learn Custom Random Forest model on the backend for highly-accurate form corrections.

## Key Features
- **Real-Time Pose Tracking**: Analyzes the user's skeleton at up to 30 FPS inside the browser.
- **Hybrid Heuristic + ML Engine**: Calculates joint angles for core functionality, overlaid with a powerful Machine Learning predictor that spots minor posture mistakes based on large datasets.
- **Dynamic Form Score & Streaks**: Gamifies the workout experience by counting reps, evaluating sets, tracking streaks, and displaying metrics on a detailed dashboard.
- **Actionable AI Feedback**: Gives spoken and visual feedback providing specific corrections (e.g. "Push knees out in line with toes" or "Hips lower") instead of generic warnings.

## Project Structure

- `frontend/`: The client-side application.
  - `index.html`: Main interface.
  - `css/styles.css`: Visual design system and animations.
  - `js/app.js`: Application logic, camera orchestration, MediaPipe initialization, and backend API integration.
  - `js/exercises.js`: Heuristic definitions for exercises (Squats, Pushups, Planks, etc.) and ML mapping logic.
  - `js/utils.js`: Math helpers for angle/distance processing.
- `backend/`: The ML training and inference pipeline.
  - `server.py`: FastAPI server that handles `POST /predict` and `POST /collect`.
  - `train.py`: The Random Forest Training script with class-balancing handles imbalanced form data.
  - `preprocess.py` & `download_dataset.py`: Utilities to prepare Kaggle datasets for ML ingestion.
  - `dataset/`: Contains synthetic and downloaded data used by the ML model.

## Quickstart

### 1. Setting up the ML Backend
First, ensure you have your Python environment ready.
```bash
cd backend
pip install -r requirements.txt
```

Start the inference server (runs on Port 8000 by default):
```bash
uvicorn server:app --reload
```

### 2. Running the Frontend UI
The frontend requires a local web server so camera device permissions correctly operate. Start a python server inside the `frontend` folder.
```bash
cd frontend
python3 -m http.server 50990
```

Open a modern browser and navigate to `http://localhost:50990/`. Click "Start Camera" on the left panel to begin.

### 3. (Optional) Retraining the ML Model
If you've collected new data via the "Record Dataset" toggle in the frontend, you can easily retrain the model.
```bash
cd backend
python3 train.py
```
This script intelligently applies `class_weight='balanced'` so even minor 'bad form' variations are detected accurately over the vast baseline of 'perfect form' predictions!
