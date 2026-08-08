// FormFit AI - Utility Math & Geometric Functions

/**
 * Calculates the angle A-B-C in degrees, where B is the vertex.
 */
function calculateAngle(a, b, c) {
    if (!a || !b || !c) return 0;
    const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
    let angle = Math.abs((radians * 180.0) / Math.PI);
    if (angle > 180.0) {
        angle = 360 - angle;
    }
    return angle;
}

/**
 * Calculates the normalized Euclidean distance between two points.
 */
function calculateDistance(a, b) {
    if (!a || !b) return 0;
    return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
}

/**
 * Gets a landmark by Mediapipe POSE index if it meets visibility threshold.
 */
function getLandmark(landmarks, index, threshold = 0.35) {
    if (!landmarks || index < 0 || index >= landmarks.length) return null;
    const lm = landmarks[index];
    // Some MediaPipe builds may not provide visibility for all points.
    if (typeof lm.visibility === 'number' && lm.visibility < threshold) return null;
    return lm;
}

/**
 * MediaPipe Pose Constants
 */
const POSE_LANDMARKS = {
    NOSE: 0,
    LEFT_EYE_INNER: 1, LEFT_EYE: 2, LEFT_EYE_OUTER: 3,
    RIGHT_EYE_INNER: 4, RIGHT_EYE: 5, RIGHT_EYE_OUTER: 6,
    LEFT_EAR: 7, RIGHT_EAR: 8,
    MOUTH_LEFT: 9, MOUTH_RIGHT: 10,
    LEFT_SHOULDER: 11, RIGHT_SHOULDER: 12,
    LEFT_ELBOW: 13, RIGHT_ELBOW: 14,
    LEFT_WRIST: 15, RIGHT_WRIST: 16,
    LEFT_PINKY: 17, RIGHT_PINKY: 18,
    LEFT_INDEX: 19, RIGHT_INDEX: 20,
    LEFT_THUMB: 21, RIGHT_THUMB: 22,
    LEFT_HIP: 23, RIGHT_HIP: 24,
    LEFT_KNEE: 25, RIGHT_KNEE: 26,
    LEFT_ANKLE: 27, RIGHT_ANKLE: 28,
    LEFT_HEEL: 29, RIGHT_HEEL: 30,
    LEFT_FOOT_INDEX: 31, RIGHT_FOOT_INDEX: 32
};

function formatMessage(title, text, bodyPart, severity) {
    return { title, text, bodyPart, severity };
}

// Simple debouncer for messages
class MessageDebouncer {
    constructor(threshold = 5) {
        this.threshold = threshold;
        this.currentMessageId = null;
        this.count = 0;
    }
    push(msgId) {
        if (this.currentMessageId === msgId) {
            this.count++;
        } else {
            this.currentMessageId = msgId;
            this.count = 1;
        }
        return this.count >= this.threshold;
    }
}
