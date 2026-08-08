// FormFit AI - Exercise Logic Configurations

const EXERCISE_DEFINITIONS = {
    push_up: {
        id: "push_up", name: "Push-Up", icon: "💪", difficulty: "Intermediate",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let shoulder = getLandmark(lms, L.LEFT_SHOULDER);
            let elbow = getLandmark(lms, L.LEFT_ELBOW);
            let wrist = getLandmark(lms, L.LEFT_WRIST);
            let hip = getLandmark(lms, L.LEFT_HIP);
            let ankle = getLandmark(lms, L.LEFT_ANKLE);
            
            if(!shoulder || !elbow || !wrist || !hip || !ankle) return null;

            let elbowAngle = calculateAngle(shoulder, elbow, wrist);
            let bodyAngle = calculateAngle(shoulder, hip, ankle);
            
            let feedback = { title: "Perfect Form", text: "Good alignment and depth.", bodyPart: "Body", severity: "good" };
            let formScore = 100;

            if (bodyAngle < 160) {
                feedback = { title: "Hips Sagging", text: "Keep your core tight and body straight.", bodyPart: "Core", severity: "error" };
                formScore = 40;
            } else if (bodyAngle > 200) {  // Given tolerance, body angle is around 180ish
                feedback = { title: "Hips Too High", text: "Lower your hips to form a straight line.", bodyPart: "Core", severity: "error" };
                formScore = 50;
            } else if (elbow.x < shoulder.x - 0.1 && elbowAngle < 90) { // simple heuristic for flaring
                feedback = { title: "Elbows Flaring", text: "Tuck elbows closer to your body.", bodyPart: "Arms", severity: "warn" };
                formScore = 70;
            }

            return {
                primaryJoint: elbow,
                primaryAngle: elbowAngle,
                phaseThresholds: { down: 90, up: 155 },
                feedback, formScore
            };
        }
    },
    squat: {
        id: "squat", name: "Squat", icon: "🦵", difficulty: "Beginner",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let lHip = getLandmark(lms, L.LEFT_HIP), rHip = getLandmark(lms, L.RIGHT_HIP);
            let lKnee = getLandmark(lms, L.LEFT_KNEE), rKnee = getLandmark(lms, L.RIGHT_KNEE);
            let lAnkle = getLandmark(lms, L.LEFT_ANKLE), rAnkle = getLandmark(lms, L.RIGHT_ANKLE);
            let lShoulder = getLandmark(lms, L.LEFT_SHOULDER), rShoulder = getLandmark(lms, L.RIGHT_SHOULDER);

            if (!lHip || !rHip || !lKnee || !rKnee || !lAnkle || !rAnkle) return null;

            let lAngle = calculateAngle(lHip, lKnee, lAnkle);
            let rAngle = calculateAngle(rHip, rKnee, rAnkle);
            // Deepest knee bend drives phase (more reliable than one side alone).
            let kneeAngle = Math.min(lAngle, rAngle);

            let midShoulder = lShoulder && rShoulder
                ? { x: (lShoulder.x + rShoulder.x) / 2, y: (lShoulder.y + rShoulder.y) / 2 }
                : (lShoulder || rShoulder);
            let midKnee = { x: (lKnee.x + rKnee.x) / 2, y: (lKnee.y + rKnee.y) / 2 };
            let midHip = { x: (lHip.x + rHip.x) / 2, y: (lHip.y + rHip.y) / 2 };

            let feedback = { title: "Ready", text: "Sit hips back, then stand tall for each rep.", bodyPart: "Legs", severity: "good" };
            let formScore = 96;

            if (lKnee.x < (lAnkle.x - 0.05) || rKnee.x < (rAnkle.x - 0.05)) {
                feedback = { title: "Knees Caving In", text: "Push knees out in line with toes.", bodyPart: "Knees", severity: "error" };
                formScore = 45;
            } else if (midShoulder && midKnee.x > midShoulder.x + 0.08) {
                feedback = { title: "Leaning Forward", text: "Keep your chest up and sit back into the hips.", bodyPart: "Back", severity: "warn" };
                formScore = 65;
            } else if (kneeAngle > 165) {
                feedback = { title: "Nice Squat", text: "Lower hips until thighs are near parallel, then stand.", bodyPart: "Legs", severity: "good" };
                formScore = 94;
            } else if (kneeAngle > 145 && kneeAngle <= 165) {
                feedback = { title: "Go Deeper", text: "Hips lower — aim for thighs near parallel to the floor.", bodyPart: "Legs", severity: "warn" };
                formScore = 72;
            } else if (kneeAngle <= 130 && kneeAngle >= 75) {
                feedback = { title: "Good Depth", text: "Drive through heels to stand tall and finish the rep.", bodyPart: "Legs", severity: "good" };
                formScore = 96;
            }

            return {
                primaryJoint: lKnee,
                primaryAngle: kneeAngle,
                // Standing ~170° = up; squat depth < 130° = down (works for partial and full squats).
                phaseThresholds: { down: 130, up: 155 },
                repCountWhen: "standUp",
                feedback,
                formScore
            };
        }
    },
    shoulder_press: {
        id: "shoulder_press", name: "Shoulder Press", icon: "🏋️", difficulty: "Advanced",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let lShoulder = getLandmark(lms, L.LEFT_SHOULDER), rShoulder = getLandmark(lms, L.RIGHT_SHOULDER);
            let lElbow = getLandmark(lms, L.LEFT_ELBOW), rElbow = getLandmark(lms, L.RIGHT_ELBOW);
            let lWrist = getLandmark(lms, L.LEFT_WRIST), rWrist = getLandmark(lms, L.RIGHT_WRIST);

            if(!lShoulder || !rShoulder || !lElbow || !rElbow || !lWrist || !rWrist) return null;

            let lElbowAngle = calculateAngle(lShoulder, lElbow, lWrist);
            let rElbowAngle = calculateAngle(rShoulder, rElbow, rWrist);
            
            let avgElbowAngle = (lElbowAngle + rElbowAngle) / 2;

            let feedback = { title: "Perfect Form", text: "Smooth and even press.", bodyPart: "Shoulders", severity: "good" };
            let formScore = 100;

            if (Math.abs(lElbowAngle - rElbowAngle) > 15) {
                feedback = { title: "Uneven Press", text: "Keep both arms symmetrical.", bodyPart: "Arms", severity: "warn" };
                formScore = 60;
            }

            return {
                primaryJoint: lElbow, // display left elbow angle
                primaryAngle: avgElbowAngle,
                phaseThresholds: { down: 100, up: 160 },
                feedback, formScore
            };
        }
    },
    bicep_curl: {
        id: "bicep_curl", name: "Bicep Curl", icon: "💪", difficulty: "Beginner",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let shoulder = getLandmark(lms, L.LEFT_SHOULDER);
            let elbow = getLandmark(lms, L.LEFT_ELBOW);
            let wrist = getLandmark(lms, L.LEFT_WRIST);

            if(!shoulder || !elbow || !wrist) return null;

            let elbowAngle = calculateAngle(shoulder, elbow, wrist);

            let feedback = { title: "Perfect Form", text: "Excellent control.", bodyPart: "Arms", severity: "good" };
            let formScore = 100;

            if (elbow.y < shoulder.y + 0.1 || elbow.x < shoulder.x - 0.1) {
                feedback = { title: "Elbow Drifting", text: "Keep elbows pinned to your sides.", bodyPart: "Elbow", severity: "warn" };
                formScore = 65;
            }

            return {
                primaryJoint: elbow,
                primaryAngle: elbowAngle,
                // Down is extension (>155), Up is flexion (<50). 
                // Using max/min logic handles both ways in detectPhase but requires custom mapping.
                // We'll standardize: 'down' = starting pos, 'up' = flexed pos.
                // Angle flips mapping: we want to track extension to flexion. 
                // For Bicep curl, starting implies extended (high angle) and flex means low angle.
                phaseThresholds: { down: 155, up: 50 }, 
                invertPhaseLogic: true, // angle goes down instead of up
                feedback, formScore
            };
        }
    },
    lateral_raise: {
        id: "lateral_raise", name: "Lateral Raise", icon: "🦅", difficulty: "Intermediate",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let lShoulder = getLandmark(lms, L.LEFT_SHOULDER), rShoulder = getLandmark(lms, L.RIGHT_SHOULDER);
            let lElbow = getLandmark(lms, L.LEFT_ELBOW), rElbow = getLandmark(lms, L.RIGHT_ELBOW);
            let lHip = getLandmark(lms, L.LEFT_HIP), rHip = getLandmark(lms, L.RIGHT_HIP);

            if(!lShoulder || !rShoulder || !lElbow || !rElbow || !lHip || !rHip) return null;

            let lRaiseAngle = calculateAngle(lHip, lShoulder, lElbow);
            let rRaiseAngle = calculateAngle(rHip, rShoulder, rElbow);
            let avgRaiseAngle = (lRaiseAngle + rRaiseAngle) / 2;

            let feedback = { title: "Perfect Form", text: "Nice movement arc.", bodyPart: "Shoulders", severity: "good" };
            let formScore = 100;

            if (Math.abs(lRaiseAngle - rRaiseAngle) > 15) {
                feedback = { title: "Uneven Raise", text: "Raise both arms simultaneously.", bodyPart: "Arms", severity: "warn" };
                formScore = 60;
            } else if (avgRaiseAngle > 100) {
                feedback = { title: "Going Too High", text: "Stop at shoulder level.", bodyPart: "Shoulders", severity: "warn" };
                formScore = 70;
            }

            return {
                primaryJoint: lShoulder,
                primaryAngle: avgRaiseAngle,
                phaseThresholds: { down: 30, up: 75 },
                feedback, formScore
            };
        }
    },
    lunge: {
        id: "lunge", name: "Lunge", icon: "🏃", difficulty: "Intermediate",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let lHip = getLandmark(lms, L.LEFT_HIP), lKnee = getLandmark(lms, L.LEFT_KNEE), lAnkle = getLandmark(lms, L.LEFT_ANKLE);
            let rHip = getLandmark(lms, L.RIGHT_HIP), rKnee = getLandmark(lms, L.RIGHT_KNEE), rAnkle = getLandmark(lms, L.RIGHT_ANKLE);

            if(!lHip || !lKnee || !lAnkle || !rHip || !rKnee || !rAnkle) return null;

            // Simple active leg detection (whichever is more bent or further forward)
            let lAngle = calculateAngle(lHip, lKnee, lAnkle);
            let rAngle = calculateAngle(rHip, rKnee, rAnkle);
            let activeLeg = (lAngle < rAngle) ? {hip: lHip, knee: lKnee, ankle: lAnkle, angle: lAngle, name: 'Left'} : {hip: rHip, knee: rKnee, ankle: rAnkle, angle: rAngle, name: 'Right'};

            let feedback = { title: "Perfect Form", text: "Good depth and posture.", bodyPart: "Legs", severity: "good" };
            let formScore = 100;

            // Knee past toes X approximation
            if (Math.abs(activeLeg.knee.x - activeLeg.ankle.x) > 0.15) {
                feedback = { title: "Knee Past Toes", text: "Take a wider step to protect knees.", bodyPart: "Knees", severity: "error" };
                formScore = 40;
            }

            return {
                primaryJoint: activeLeg.knee,
                primaryAngle: activeLeg.angle,
                phaseThresholds: { down: 100, up: 160 },
                feedback, formScore
            };
        }
    },
    plank: {
        id: "plank", name: "Plank", icon: "⏱️", difficulty: "Intermediate",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let shoulder = getLandmark(lms, L.LEFT_SHOULDER);
            let hip = getLandmark(lms, L.LEFT_HIP);
            let ankle = getLandmark(lms, L.LEFT_ANKLE);

            if(!shoulder || !hip || !ankle) return null;

            let bodyAngle = calculateAngle(shoulder, hip, ankle);
            
            let feedback = { title: "Perfect Form", text: "Body is straight. Hold it!", bodyPart: "Core", severity: "good" };
            let formScore = 100;

            if (hip.y > shoulder.y + 0.06) {
                feedback = { title: "Hips Sagging", text: "Tense your core to lift hips.", bodyPart: "Core", severity: "error" };
                formScore = 40;
            } else if (bodyAngle < 160) {
                feedback = { title: "Hips Too High", text: "Lower your hips to align with shoulders.", bodyPart: "Core", severity: "warn" };
                formScore = 65;
            }

            return {
                primaryJoint: hip,
                primaryAngle: bodyAngle,
                isTimerHold: true, // Special flag for plank
                phaseThresholds: { down: 150, up: 175 },
                feedback, formScore
            };
        }
    },
    jumping_jack: {
        id: "jumping_jack", name: "Jumping Jack", icon: "⭐", difficulty: "Beginner",
        analyze: (lms, sensitivityTolerance) => {
            let L = POSE_LANDMARKS;
            let lWrist = getLandmark(lms, L.LEFT_WRIST), rWrist = getLandmark(lms, L.RIGHT_WRIST);
            let lAnkle = getLandmark(lms, L.LEFT_ANKLE), rAnkle = getLandmark(lms, L.RIGHT_ANKLE);
            let lShoulder = getLandmark(lms, L.LEFT_SHOULDER), rShoulder = getLandmark(lms, L.RIGHT_SHOULDER);

            if (!lWrist || !rWrist || !lAnkle || !rAnkle || !lShoulder || !rShoulder) return null;

            let shoulderDist = calculateDistance(lShoulder, rShoulder) || 0.1;
            let armSpread = calculateDistance(lWrist, rWrist) / shoulderDist;
            let footSpread = calculateDistance(lAnkle, rAnkle) / shoulderDist;
            // y increases downward in normalized coords — hands above shoulders => wrist.y < shoulder.y
            let avgWristY = (lWrist.y + rWrist.y) / 2;
            let avgShoulderY = (lShoulder.y + rShoulder.y) / 2;
            let handsAboveShoulders = avgWristY < avgShoulderY - 0.02;

            // Reps follow ARM spread only so stepping feet without raising arms does not count.
            let phaseMetric = armSpread * 50;
            let feedback = { title: "Good Rhythm", text: "Jump: arms overhead, feet wide, then return.", bodyPart: "Full Body", severity: "good" };
            let formScore = 92;

            if (footSpread > 1.35 && armSpread < 1.2) {
                feedback = { title: "Raise Your Arms", text: "Bring hands up to shoulder height or above on each jump — do not only step the feet.", bodyPart: "Arms", severity: "error" };
                formScore = 35;
            } else if (armSpread > 1.35 && !handsAboveShoulders) {
                feedback = { title: "Arms Not High Enough", text: "Lift arms out and up — elbows and wrists above shoulder line at the top.", bodyPart: "Arms", severity: "warn" };
                formScore = 55;
            } else if (armSpread > 1.5 && handsAboveShoulders) {
                feedback = { title: "Strong Jack", text: "Good — full range on arms and legs.", bodyPart: "Full Body", severity: "good" };
                formScore = 98;
            }

            return {
                primaryJoint: lShoulder,
                primaryAngle: phaseMetric,
                phaseThresholds: { down: 52, up: 82 },
                repCountWhen: "jackClose",
                armsValidForRep: armSpread > 1.28 && handsAboveShoulders,
                feedback,
                formScore
            };
        }
    }
};

const ML_FEEDBACK_MAP = {
    'hips_sagging': { text: "Keep your core tight and body straight.", bodyPart: "Core" },
    'hips_too_high': { text: "Lower your hips to form a straight line.", bodyPart: "Core" },
    'elbows_flaring': { text: "Tuck elbows closer to your body.", bodyPart: "Arms" },
    'flaring_elbows': { text: "Tuck elbows closer to your body.", bodyPart: "Arms" },
    'knees_caving_in': { text: "Push knees out in line with toes.", bodyPart: "Knees" },
    'knees_caving': { text: "Push knees out in line with toes.", bodyPart: "Knees" },
    'leaning_forward': { text: "Keep your chest up and sit back into the hips.", bodyPart: "Back" },
    'not_deep_enough': { text: "Hips lower — aim for thighs near parallel to the floor.", bodyPart: "Legs" },
    'uneven_press': { text: "Keep both arms symmetrical.", bodyPart: "Arms" },
    'elbow_drifting': { text: "Keep elbows pinned to your sides.", bodyPart: "Elbow" },
    'going_too_high': { text: "Stop at shoulder level.", bodyPart: "Shoulders" },
    'knee_past_toes': { text: "Take a wider step to protect knees.", bodyPart: "Knees" },
    'raise_your_arms': { text: "Bring hands up to shoulder height or above.", bodyPart: "Arms" },
    'bad_form': { text: "Please adjust your pose.", bodyPart: "Body" }
};

/**
 * Main Analysis Engine Router
 */
function analyzeExercise(landmarks, exerciseId, sessionState) {
    let exercise = EXERCISE_DEFINITIONS[exerciseId];
    if (!exercise) return null;
    
    // Sensitivity impacts phase margin of error, but angle checking is static for now.
    // 0 = low (15deg), 1 = medium (8deg), 2 = high (3deg)
    let margin = 8;
    if(sessionState.sensitivity == 0) margin = 15;
    if(sessionState.sensitivity == 2) margin = 3;

    let res = exercise.analyze(landmarks, margin);

    // -- HYBRID ML FALLBACK LOGIC --
    // If backend ML is providing a prediction, we override the heuristic feedback
    if (sessionState.mlPrediction && sessionState.mlConfidence > 0.5) {
        let p = sessionState.mlPrediction;
        if (p === 'perfect_form') {
            res.feedback = { title: "Perfect Form (ML)", text: "Good alignment.", bodyPart: "Body", severity: "good" };
            res.formScore = 100;
        } else {
            // Generalize the error mapping
            let title = p.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            let text = "Your form is bad. Please adjust your pose.";
            let bodyPart = "Body";
            
            if (ML_FEEDBACK_MAP[p]) {
                text = "Your form is bad. " + ML_FEEDBACK_MAP[p].text;
                bodyPart = ML_FEEDBACK_MAP[p].bodyPart;
            }
            
            res.feedback = { title: `${title} (ML)`, text: text, bodyPart: bodyPart, severity: "error" };
            res.formScore = 40;
        }
    }

    return res;
}

/**
 * State Machine for Repetitions based on Primary Angle
 */
function detectPhase(currentAngle, thresholds, currentPhase, invertLogic = false) {
    if (invertLogic) {
        if (currentAngle < thresholds.up) return 'up';
        if (currentAngle > thresholds.down) return 'down';
    } else {
        if (currentAngle > thresholds.up) return 'up';
        if (currentAngle < thresholds.down) return 'down';
    }
    return 'transition';
}
