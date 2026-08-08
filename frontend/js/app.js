// FormFit AI - Application & Presentation Layer

// --- STATE MANAGEMENT ---
let sessionState = {
    activeExerciseId: null,
    sensitivity: 1, // 0=Low, 1=Med, 2=High
    isCameraRunning: false,
    repCount: 0,
    currentPhase: 'down', // 'up' | 'down' | 'transition'
    formScore: 100,
    scoreHistory: [], // Scores per rep
    currentStreak: 0,
    bestStreak: 0,
    totalReps: 0,
    totalSets: 0,
    feedbackLog: [],
    jackPeakValid: false,

    // ML Backend state
    isRecordingData: false,
    mlLabel: 'perfect_form',
    mlPrediction: null,
    mlConfidence: 0
};

// --- DOM ELEMENTS ---
const refs = {
    exerciseGrid: document.getElementById('exerciseGrid'),
    sensitivitySlider: document.getElementById('sensitivitySlider'),
    sensitivityLabel: document.getElementById('sensitivityValLabel'),
    toggleCameraBtn: document.getElementById('toggleCameraBtn'),
    video: document.getElementById('inputVideo'),
    canvas: document.getElementById('outputCanvas'),
    bbUI: document.getElementById('boundingBoxUI'),
    fpsCounter: document.getElementById('fpsCounter'),
    msgOverlay: document.getElementById('videoMessageOverlay'),
    msgText: document.getElementById('videoMessageText'),
    hudExeName: document.getElementById('hudExerciseName'),
    hudRepCount: document.getElementById('hudRepCount'),
    hudPhaseName: document.getElementById('hudPhaseName'),
    hudPhaseFill: document.getElementById('hudPhaseFill'),
    hudScoreRing: document.getElementById('hudScoreRing'),
    hudScoreText: document.getElementById('hudScoreText'),
    camStatusDot: document.getElementById('cameraStatusDot'),
    camStatusText: document.getElementById('cameraStatusText'),
    feedbackCard: document.getElementById('feedbackCard'),
    fbIcon: document.getElementById('feedbackIcon'),
    fbTitle: document.getElementById('feedbackTitle'),
    fbInst: document.getElementById('feedbackInstruction'),
    fbBP: document.getElementById('feedbackBodyPart'),
    metricScore: document.getElementById('metricScore'),
    metricReps: document.getElementById('metricReps'),
    metricAngle: document.getElementById('metricAngle'),
    metricStreak: document.getElementById('metricStreak'),
    historyList: document.getElementById('feedbackHistoryList'),
    btnNewSet: document.getElementById('btnNewSet'),
    btnEndSession: document.getElementById('btnEndSession'),
    dashSets: document.getElementById('dashSets'),
    dashTotReps: document.getElementById('dashTotReps'),
    dashAvgScore: document.getElementById('dashAvgScore'),
    dashBestStreak: document.getElementById('dashBestStreak'),
    chkRecordML: document.getElementById('chkRecordML'),
    selMlLabel: document.getElementById('selMlLabel')
};

// Internal Instances
let pose, camera;
let fallbackStream = null;
let fallbackLoopRaf = null;
let fallbackPoseLoopRunning = false;
let isMediaPipeInitInProgress = false;
let isPoseFrameInFlight = false;
let lastPoseSendAt = 0;
let poseSendCount = 0;
let poseCallbackCount = 0;
let lastPoseCallbackAt = 0;
let consecutivePoseSendErrors = 0;
let isRecoveringPose = false;
let lastPoseRecoverAt = 0;
let lastDiagAt = performance.now();
let lastSendSnapshot = 0;
let lastCallbackSnapshot = 0;
let canvasCtx = refs.canvas.getContext('2d');
let formChartInstance;
let lastFrameTime = performance.now();
let frames = 0;
let fps = 0;
let debouncer = new MessageDebouncer(5);
const APP_BUILD_STAMP = "debug-2026-04-08-1";

// --- INITIALIZATION ---
function initApp() {
    // Visible runtime stamp to verify the latest JS file is actually loaded.
    refs.camStatusText.textContent = `Loaded ${APP_BUILD_STAMP}`;
    refs.fpsCounter.textContent = `JS:${APP_BUILD_STAMP} FPS:0`;
    // Always-on diagnostics (even when camera is off) so silent failures are visible.
    setInterval(() => {
        updatePipelineDiagnostics(true);
    }, 1000);

    populateExerciseCards();
    initChart();
    attachEventListeners();
    initMediaPipe();
    
    // Default to an upright movement to improve first-run detection success.
    selectExercise('squat');

}

// --- ML FASTAPI NETWORK LOGIC ---
const flattenLandmarks = (lms) => {
    let arr = [];
    lms.forEach(l => { arr.push(l.x, l.y, l.z, l.visibility); });
    return arr;
};

let lastPredictTime = 0;
async function fetchMLPrediction(features, exerciseId) {
    if (performance.now() - lastPredictTime < 200) return; // limit to 5 fps
    lastPredictTime = performance.now();
    try {
        const res = await fetch("http://localhost:8000/predict", {
            method: "POST", headers:{"Content-Type":"application/json"},
            body: JSON.stringify({exercise_id: exerciseId, features})
        });
        const data = await res.json();
        if (data.prediction) {
            sessionState.mlPrediction = data.prediction;
            sessionState.mlConfidence = data.confidence;
        }
    } catch(e) {
        sessionState.mlPrediction = null; // Backend not reachable
    }
}

let lastCollectTime = 0;
async function fetchMLCollect(features, exerciseId, label) {
    if (performance.now() - lastCollectTime < 100) return; // 10 FPS max data collection
    lastCollectTime = performance.now();
    try {
        await fetch("http://localhost:8000/collect", {
            method: "POST", headers:{"Content-Type":"application/json"},
            body: JSON.stringify({exercise_id: exerciseId, features, label})
        });
    } catch(e) {}
}

function populateExerciseCards() {
    refs.exerciseGrid.innerHTML = '';
    Object.values(EXERCISE_DEFINITIONS).forEach(ex => {
        const card = document.createElement('div');
        card.className = 'ex-card';
        card.id = `ex-${ex.id}`;
        card.innerHTML = `
            <div class="icon">${ex.icon}</div>
            <div class="details">
                <span class="name">${ex.name}</span>
                <span class="difficulty">${ex.difficulty}</span>
            </div>
        `;
        card.addEventListener('click', () => selectExercise(ex.id));
        refs.exerciseGrid.appendChild(card);
    });
}

function selectExercise(id) {
    sessionState.activeExerciseId = id;
    document.querySelectorAll('.ex-card').forEach(c => c.classList.remove('active'));
    document.getElementById(`ex-${id}`).classList.add('active');
    refs.hudExeName.textContent = EXERCISE_DEFINITIONS[id].name;
    
    // Reset Set
    resetSet();
}

function initChart() {
    const ctx = document.getElementById('formScoreChart').getContext('2d');
    Chart.defaults.color = '#94A3B8';
    Chart.defaults.font.family = 'system-ui';
    
    formChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Form Score / Rep',
                data: [],
                borderColor: '#1D9E75',
                backgroundColor: 'rgba(29, 158, 117, 0.2)',
                tension: 0.4, fill: true,
                pointBackgroundColor: '#1D9E75'
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { min: 0, max: 100 } },
            plugins: { legend: { display: false } }
        }
    });
}

// --- MEDIAPIPE CORE ---
function initMediaPipe() {
    if (typeof Pose === 'undefined') {
        refs.camStatusText.textContent = "Pose library not loaded";
        refs.msgOverlay.classList.remove('hidden');
        refs.msgText.textContent = "Pose library failed to load.";
        return;
    }
    if (typeof Camera === 'undefined') {
        refs.camStatusText.textContent = "Camera utils not loaded";
        refs.msgOverlay.classList.remove('hidden');
        refs.msgText.textContent = "Camera utils library failed to load.";
        return;
    }

    // Load internal Pose model/wasm assets from local vendor files.
    pose = new Pose({locateFile: (file) => `vendor/mediapipe/${file}`});
    pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        smoothSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });
    pose.onResults(onPoseResults);

    const sendPoseSafe = async () => {
        if (!sessionState.isCameraRunning) return;
        if (isPoseFrameInFlight) return;
        if (refs.video.readyState < 2 || refs.video.videoWidth === 0 || refs.video.videoHeight === 0) return;
        if (refs.video.paused || refs.video.ended) return;
        const now = performance.now();
        // Cap pose processing rate for runtime stability.
        if (now - lastPoseSendAt < 66) return; // ~15 fps max

        isPoseFrameInFlight = true;
        lastPoseSendAt = now;
        try {
            poseSendCount++;
            updatePipelineDiagnostics();
            await pose.send({ image: refs.video });
            consecutivePoseSendErrors = 0;
        } catch (e) {
            console.warn("Pose frame send failed:", e);
            consecutivePoseSendErrors++;
            recoverPoseRuntimeIfNeeded();
        } finally {
            isPoseFrameInFlight = false;
        }
    };

    camera = new Camera(refs.video, {
        onFrame: async () => {
            await sendPoseSafe();
        },
        width: 640, height: 480
    });

    // Reuse same safe sender in fallback path.
    refs.video._sendPoseSafe = sendPoseSafe;

}

function recreatePoseInstance() {
    // Recreate only Pose runtime; camera callback reads latest `pose` reference.
    pose = new Pose({locateFile: (file) => `vendor/mediapipe/${file}`});
    pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        smoothSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });
    pose.onResults(onPoseResults);
}

function recoverPoseRuntimeIfNeeded() {
    if (!sessionState.isCameraRunning || isRecoveringPose) return;
    if (consecutivePoseSendErrors < 3) return;
    const now = performance.now();
    if (now - lastPoseRecoverAt < 2000) return; // backoff between recoveries

    isRecoveringPose = true;
    lastPoseRecoverAt = now;
    try {
        recreatePoseInstance();
        refs.bbUI.classList.add('hidden');
        consecutivePoseSendErrors = 0;
    } catch (err) {
        console.error("Pose runtime recovery failed:", err);
        refs.camStatusText.textContent = "Pose recovery failed";
    } finally {
        isRecoveringPose = false;
    }
}

async function ensureMediaPipeReady(timeoutMs = 8000) {
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
        if (typeof Pose !== 'undefined' && typeof Camera !== 'undefined') return true;
        await new Promise(r => setTimeout(r, 100));
    }
    return false;
}

async function ensurePosePipelineInitialized() {
    if (pose && camera) return true;
    if (isMediaPipeInitInProgress) return false;
    isMediaPipeInitInProgress = true;
    try {
        refs.msgOverlay.classList.remove('hidden');
        refs.msgText.textContent = "Loading pose library...";
        const ready = await ensureMediaPipeReady();
        if (!ready) {
            refs.camStatusText.textContent = "Pose library load timeout";
            refs.msgText.textContent = "Pose library load timeout.";
            return false;
        }
        initMediaPipe();
        return Boolean(pose && camera);
    } finally {
        isMediaPipeInitInProgress = false;
    }
}

function updatePipelineDiagnostics(force = false) {
    const now = performance.now();
    if (!force && now - lastDiagAt < 1000) return;
    const sendsPerSec = poseSendCount - lastSendSnapshot;
    const callbacksPerSec = poseCallbackCount - lastCallbackSnapshot;
    lastSendSnapshot = poseSendCount;
    lastCallbackSnapshot = poseCallbackCount;
    lastDiagAt = now;
    refs.fpsCounter.textContent = `JS:${APP_BUILD_STAMP} FPS:${fps} S:${sendsPerSec}/s C:${callbacksPerSec}/s`;

    // If callbacks stop for too long, clear stale box/UI state.
    if (sessionState.isCameraRunning && lastPoseCallbackAt > 0 && now - lastPoseCallbackAt > 1500) {
        refs.bbUI.classList.add('hidden');
        refs.camStatusText.textContent = "No person detected";
    }
}

async function toggleCamera() {
    if (!pose || !camera) {
        const ok = await ensurePosePipelineInitialized();
        if (!ok) {
            refs.msgOverlay.classList.remove('hidden');
            refs.msgText.textContent = "Pose pipeline not initialized.";
            refs.camStatusText.textContent = "Pose init failed";
            return;
        }
    }
    if (sessionState.isCameraRunning) {
        sessionState.isCameraRunning = false;
        try { camera.stop(); } catch (e) {}
        if (fallbackLoopRaf) {
            cancelAnimationFrame(fallbackLoopRaf);
            fallbackLoopRaf = null;
        }
        fallbackPoseLoopRunning = false;
        isPoseFrameInFlight = false;
        if (fallbackStream) {
            fallbackStream.getTracks().forEach(t => t.stop());
            fallbackStream = null;
        }
        if (refs.video.srcObject) refs.video.srcObject = null;
        sessionState.isCameraRunning = false;
        refs.toggleCameraBtn.textContent = 'Start Camera';
        refs.toggleCameraBtn.classList.replace('danger', 'primary');
        refs.camStatusDot.classList.remove('active');
        refs.camStatusText.textContent = "Camera Off";
        refs.canvas.style.opacity = 0;
        refs.bbUI.classList.add('hidden');
        poseSendCount = 0;
        poseCallbackCount = 0;
        lastSendSnapshot = 0;
        lastCallbackSnapshot = 0;
        refs.fpsCounter.textContent = 'FPS: 0';
    } else {
        refs.msgOverlay.classList.remove('hidden');
        refs.msgText.textContent = "Loading camera...";
        sessionState.isCameraRunning = true;
        try {
            await camera.start();
        } catch (primaryErr) {
            console.error("Camera.start failed:", primaryErr);

            // Fallback path for environments where camera_utils start can fail.
            try {
                fallbackStream = await navigator.mediaDevices.getUserMedia({
                    video: { width: 640, height: 480, facingMode: "user" },
                    audio: false
                });
                refs.video.srcObject = fallbackStream;
                await refs.video.play();
                // Keep driving Pose with video frames.
                fallbackPoseLoopRunning = true;
                const drive = async () => {
                    if (!sessionState.isCameraRunning || !fallbackStream || !fallbackPoseLoopRunning) return;
                    try {
                        if (typeof refs.video._sendPoseSafe === 'function') {
                            await refs.video._sendPoseSafe();
                        }
                    } catch (e) {
                        console.error("Pose send fallback error:", e);
                    } finally {
                        fallbackLoopRaf = requestAnimationFrame(drive);
                    }
                };
                drive();
            } catch (fallbackErr) {
                console.error("Fallback getUserMedia failed:", fallbackErr);
                const reason = fallbackErr && fallbackErr.name ? fallbackErr.name : "UnknownError";
                refs.msgText.textContent = `Camera failed: ${reason}`;
                refs.camStatusText.textContent = `Camera error (${reason})`;
                refs.camStatusDot.classList.remove('active');
                sessionState.isCameraRunning = false;
                return;
            }
        }
        refs.toggleCameraBtn.textContent = 'Stop Camera';
        refs.toggleCameraBtn.classList.replace('primary', 'danger');
        refs.camStatusDot.classList.add('active');
        refs.camStatusText.textContent = "Live";
        refs.msgOverlay.classList.add('hidden');
        refs.canvas.style.opacity = 1;

        // Adjust canvas to match video display size
        refs.canvas.width = refs.video.videoWidth || 640;
        refs.canvas.height = refs.video.videoHeight || 480;
    }
}

// --- FRAME PROCESSING ---
function onPoseResults(results) {
    lastPoseCallbackAt = performance.now();
    consecutivePoseSendErrors = 0;
    poseCallbackCount++;
    updatePipelineDiagnostics();
    refs.msgOverlay.classList.add('hidden');
    refs.camStatusText.textContent = "Live";
    calculateFPS();
    
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, refs.canvas.width, refs.canvas.height);
    
    // Video is mirrored via CSS, so we mirror the canvas drawing
    // Don't draw image to canvas if we rely on CSS mirroring of canvas overlaying CSS mirrored video.
    // The `<canvas>` is transparent overlay over `<video>`.
    
    if (!results.poseLandmarks) {
        refs.bbUI.classList.add('hidden');
        refs.camStatusText.textContent = "No person detected";
        canvasCtx.restore();
        return;
    }
    refs.camStatusText.textContent = "Live";

    const features = flattenLandmarks(results.poseLandmarks);
    
    if (sessionState.isRecordingData) {
        fetchMLCollect(features, sessionState.activeExerciseId, sessionState.mlLabel);
    } else {
        fetchMLPrediction(features, sessionState.activeExerciseId);
    }

    const { feedback, formScore, primaryJoint, primaryAngle, phaseThresholds, invertPhaseLogic, repCountWhen, armsValidForRep } = 
        analyzeExercise(results.poseLandmarks, sessionState.activeExerciseId, sessionState) || {};

    if (feedback) {
        processFeedback(feedback, formScore);
        processReps(primaryAngle, phaseThresholds, invertPhaseLogic, repCountWhen, armsValidForRep);
        updateHUD(primaryAngle, feedback, formScore);
        drawOverlay(results.poseLandmarks, feedback.severity, primaryJoint, primaryAngle);
    } else {
        // Pose exists, but not enough confident landmarks for this exercise.
        refs.fbTitle.textContent = "Adjust Position";
        refs.fbInst.textContent = "Move back a bit and keep your full body visible in frame.";
        refs.fbBP.textContent = "Camera Framing";
        refs.feedbackCard.style.background = 'var(--warn-bg)';
        refs.feedbackCard.style.color = 'var(--warn-text)';
        refs.fbIcon.textContent = '!';
        refs.fbIcon.className = 'icon warn';
        drawOverlay(results.poseLandmarks, 'warn');
    }

    canvasCtx.restore();
}

function processFeedback(fb, score) {
    // Smooth score
    sessionState.formScore = (sessionState.formScore * 0.9) + (score * 0.1);
    
    if (debouncer.push(fb.title)) {
        if (sessionState.feedbackLog.length === 0 || sessionState.feedbackLog[0].title !== fb.title) {
            // New persistent message
            triggerFeedbackUI(fb);
            logFeedback(fb);
        }
    }
}

function processReps(angle, thresholds, invertLogic = false, repCountWhen = 'downAfterUp', armsValidForRep = true) {
    if (angle === undefined) return;

    let previousPhase = sessionState.currentPhase;
    let newPhase = detectPhase(angle, thresholds, previousPhase, invertLogic);

    // Jumping jack: remember if arms were actually raised during the "open" phase (spread is low at close).
    if (repCountWhen === 'jackClose' && newPhase === 'up') {
        if (previousPhase === 'down') {
            sessionState.jackPeakValid = armsValidForRep;
        } else {
            sessionState.jackPeakValid = sessionState.jackPeakValid || armsValidForRep;
        }
    }

    if (newPhase === 'transition' || newPhase === previousPhase) {
        return;
    }

    sessionState.currentPhase = newPhase;

    let countThisRep = false;
    if (repCountWhen === 'standUp') {
        countThisRep = newPhase === 'up' && previousPhase === 'down';
    } else if (repCountWhen === 'jackClose') {
        countThisRep = newPhase === 'down' && previousPhase === 'up' && sessionState.jackPeakValid;
        if (countThisRep) {
            sessionState.jackPeakValid = false;
        }
    } else {
        countThisRep = newPhase === 'down' && previousPhase === 'up';
    }

    if (countThisRep) {
        sessionState.repCount++;
        sessionState.totalReps++;

        if (sessionState.formScore > 80) sessionState.currentStreak++;
        else sessionState.currentStreak = 0;

        if (sessionState.currentStreak > sessionState.bestStreak)
            sessionState.bestStreak = sessionState.currentStreak;

        sessionState.scoreHistory.push(Math.round(sessionState.formScore));
        updateChart();
        updateDashboard();
    }
}

// --- RENDERING / DOM UPDATES ---
function drawOverlay(landmarks, severity, pJoint, pAngle) {
    const w = refs.canvas.width;
    const h = refs.canvas.height;
    
    let color = '#5DCAA5'; // good
    if(severity === 'warn') color = '#EF9F27';
    if(severity === 'error') color = '#E24B4A';

    // Bounding Box Logic
    let minX = 1, minY = 1, maxX = 0, maxY = 0;
    landmarks.forEach(l => {
        if(l.x < minX) minX = l.x; if(l.x > maxX) maxX = l.x;
        if(l.y < minY) minY = l.y; if(l.y > maxY) maxY = l.y;
    });
    
    // CSS bounding box (needs mirroring consideration)
    refs.bbUI.classList.remove('hidden');
    // Bounding box rect on overlapping mirrored video container
    refs.bbUI.style.left = `${(1 - maxX) * 100}%`; // inverted for mirror
    refs.bbUI.style.top = `${minY * 100}%`;
    refs.bbUI.style.width = `${(maxX - minX) * 100}%`;
    refs.bbUI.style.height = `${(maxY - minY) * 100}%`;
    // Keep person-detection rectangle clearly visible as green.
    refs.bbUI.style.borderColor = '#22c55e';

    // Draw Skeleton using Drawing Utils
    // Need custom coloring for Connectors
    drawConnectors(canvasCtx, landmarks, POSE_CONNECTIONS, {color: color, lineWidth: 3});
    drawLandmarks(canvasCtx, landmarks, {color: '#ffffff', fillColor: color, lineWidth: 2, radius: 4});

    // Draw Angle Arc and Text
    if (pJoint && pAngle !== null) {
        let px = pJoint.x * w; 
        let py = pJoint.y * h;
        // The canvas contexts don't automatically mirror x coordinates for custom draws if the CSS mirrors it
        // We just draw it normally on the canvas, CSS handles mirror. 
        // Wait, text will be mirrored! So we need to reverse scale inside canvas for text.
        
        canvasCtx.save();
        canvasCtx.translate(px, py);
        canvasCtx.scale(-1, 1); // Flip back text and arc geometry to be readable
        
        // Arc (just purely decorative circle background)
        canvasCtx.beginPath();
        canvasCtx.arc(0, 0, 25, 0, 2 * Math.PI);
        canvasCtx.fillStyle = 'rgba(0,0,0,0.5)';
        canvasCtx.fill();
        
        canvasCtx.fillStyle = 'white';
        canvasCtx.font = "bold 14px system-ui";
        canvasCtx.textAlign = "center";
        canvasCtx.textBaseline = "middle";
        canvasCtx.fillText(`${Math.round(pAngle)}°`, 0, 0);
        
        canvasCtx.restore();
    }
}

function updateHUD(angle, fb, score) {
    refs.metricScore.textContent = `${Math.round(sessionState.formScore)}%`;
    refs.metricReps.textContent = sessionState.repCount;
    refs.hudRepCount.textContent = sessionState.repCount;
    
    if(angle !== undefined) refs.metricAngle.textContent = `${Math.round(angle)}°`;
    refs.metricStreak.textContent = sessionState.currentStreak;
    
    // Phase Progress Bar mapping
    let phaseP = sessionState.currentPhase === 'up' ? 100 : (sessionState.currentPhase === 'down' ? 0 : 50);
    refs.hudPhaseName.textContent = sessionState.currentPhase.toUpperCase();
    refs.hudPhaseFill.style.width = `${phaseP}%`;
    
    // Ring Update
    let dashOffset = 100 - sessionState.formScore;
    refs.hudScoreRing.style.strokeDasharray = `${sessionState.formScore}, 100`;
    refs.hudScoreText.textContent = `${Math.round(sessionState.formScore)}%`;
    
    let ringC = 'var(--primary)';
    if(sessionState.formScore < 50) ringC = 'var(--error-stroke)';
    else if(sessionState.formScore < 80) ringC = 'var(--warn-stroke)';
    refs.hudScoreRing.style.stroke = ringC;
}

function triggerFeedbackUI(fb) {
    refs.fbTitle.textContent = fb.title;
    refs.fbInst.textContent = fb.text;
    refs.fbBP.textContent = fb.bodyPart;
    
    refs.feedbackCard.className = 'feedback-card'; // reset
    refs.feedbackCard.style.background = `var(--${fb.severity}-bg)`;
    refs.feedbackCard.style.color = `var(--${fb.severity}-text)`;
    
    if (fb.severity === 'good') refs.fbIcon.textContent = '✓';
    if (fb.severity === 'warn') refs.fbIcon.textContent = '!';
    if (fb.severity === 'error') refs.fbIcon.textContent = '✗';
    refs.fbIcon.className = `icon ${fb.severity}`;

    // Read out loud
    if ('speechSynthesis' in window && fb.severity !== 'good') {
        let utterance = new SpeechSynthesisUtterance(fb.text);
        utterance.rate = 1.2;
        window.speechSynthesis.speak(utterance);
    }
}

function logFeedback(fb) {
    sessionState.feedbackLog.unshift({ ...fb, time: new Date().toLocaleTimeString() });
    if(sessionState.feedbackLog.length > 10) sessionState.feedbackLog.pop();
    
    refs.historyList.innerHTML = sessionState.feedbackLog.map(log => `
        <div class="hist-item ${log.severity}">
            <span class="hist-time">${log.time.split(' ')[0]}</span>
            <span class="hist-text"><strong>${log.title}</strong> - ${log.text}</span>
        </div>
    `).join('');
}

// --- UTILS & EVENT HANDLERS ---
function resetSet() {
    sessionState.repCount = 0;
    sessionState.scoreHistory = [];
    sessionState.jackPeakValid = false;
    // Squat counts reps when standing up; "up" = standing (high knee angle). Others default to "down".
    sessionState.currentPhase = sessionState.activeExerciseId === 'squat' ? 'up' : 'down';
    updateChart();
    updateHUD(0, {}, 100);
}

function endSession() {
    if(sessionState.isCameraRunning) toggleCamera();
    alert(`Session Complete!\nSets: ${sessionState.totalSets}\nReps: ${sessionState.totalReps}`);
    resetSet();
    sessionState.totalReps = 0; sessionState.totalSets = 0; sessionState.currentStreak = 0; sessionState.bestStreak = 0;
    updateDashboard();
}

function updateChart() {
    formChartInstance.data.labels = sessionState.scoreHistory.map((_, i) => i + 1);
    formChartInstance.data.datasets[0].data = sessionState.scoreHistory;
    formChartInstance.update();
}

function updateDashboard() {
    refs.dashSets.textContent = sessionState.totalSets;
    refs.dashTotReps.textContent = sessionState.totalReps;
    refs.dashBestStreak.textContent = sessionState.bestStreak;
    
    let avg = 0;
    if (sessionState.scoreHistory.length > 0) {
        avg = sessionState.scoreHistory.reduce((a,b)=>a+b, 0) / sessionState.scoreHistory.length;
    }
    refs.dashAvgScore.textContent = `${Math.round(avg)}%`;
}

function attachEventListeners() {
    refs.toggleCameraBtn.addEventListener('click', toggleCamera);
    
    refs.sensitivitySlider.addEventListener('input', (e) => {
        sessionState.sensitivity = parseInt(e.target.value);
        let lbls = ['Low', 'Medium', 'High'];
        refs.sensitivityLabel.textContent = lbls[sessionState.sensitivity];
    });

    refs.btnNewSet.addEventListener('click', () => {
        if(sessionState.repCount > 0) sessionState.totalSets++;
        resetSet();
        updateDashboard();
    });
    
    refs.btnEndSession.addEventListener('click', endSession);

    // ML Listeners
    refs.chkRecordML.addEventListener('change', (e) => {
        sessionState.isRecordingData = e.target.checked;
        refs.selMlLabel.style.display = e.target.checked ? 'block' : 'none';
        
        if (e.target.checked) {
            refs.hudExeName.textContent = "RECORDING DATA...";
            refs.hudExeName.style.color = "var(--error-stroke)";
        } else {
            refs.hudExeName.textContent = EXERCISE_DEFINITIONS[sessionState.activeExerciseId] ? EXERCISE_DEFINITIONS[sessionState.activeExerciseId].name : "";
            refs.hudExeName.style.color = "inherit";
        }
    });

    refs.selMlLabel.addEventListener('change', (e) => {
        sessionState.mlLabel = e.target.value;
    });
}

function calculateFPS() {
    frames++;
    const now = performance.now();
    if (now - lastFrameTime >= 1000) {
        fps = Math.round((frames * 1000) / (now - lastFrameTime));
        frames = 0;
        lastFrameTime = now;
        updatePipelineDiagnostics(true);
        
        // Auto-downgrade performance if needed
        if (fps < 15 && pose) {
            // we cannot change modelComplexity dynamically on the fly without reloading, but we could pause
            // console.warn('Low FPS detected');
        }
    }
}

// Start
document.addEventListener('DOMContentLoaded', initApp);
