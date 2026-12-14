/* 웹캠과 ml5 모델 관리 */

const Camera = (() => {
  const video = document.getElementById("webcam");
  const models = {};
  const MOCK = new URLSearchParams(location.search).has("mock");
  const mockStart = performance.now();
  let stream = null;
  let initPromise = null;
  let currentType = null;
  let currentModel = null;
  let latest = { poses: [], hands: [] };
  let lastDetectionAt = 0;

  function mockPose() {
    const t = (performance.now() - mockStart) / 1000;
    const kick = Math.pow(Math.max(0, Math.sin(t * 3.1)), 10);
    return {
      nose: { x: 320 + Math.sin(t * 0.9) * 95, y: 140, confidence: 0.95 },
      left_ear: { x: 252, y: 150, confidence: 0.9 },
      right_ear: { x: 388, y: 150, confidence: 0.9 },
      left_ankle: { x: 280, y: 470 - kick * 170, confidence: 0.9 },
      right_ankle: { x: 360, y: 470, confidence: 0.9 },
      keypoints: [],
    };
  }

  function mockHand() {
    const t = (performance.now() - mockStart) / 1000;
    return {
      index_finger_tip: {
        x: 320 + Math.cos(t * 1.7) * 190,
        y: 250 + Math.sin(t * 1.7) * 125,
        confidence: 0.9,
      },
      wrist: {
        x: 320 + Math.sin(t * 7.5) * 95,
        y: 300 + Math.cos(t * 7.5) * 30,
        confidence: 0.9,
      },
      keypoints: [],
    };
  }

  async function init() {
    if (MOCK) return;
    if (stream) {
      if (video.paused) await video.play().catch(() => {});
      return;
    }
    if (initPromise) return initPromise;

    initPromise = (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("이 브라우저에서는 카메라를 사용할 수 없습니다.");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
        },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      if (!video.videoWidth) {
        await new Promise((resolve) => {
          const done = () => resolve();
          video.addEventListener("loadedmetadata", done, { once: true });
          setTimeout(done, 1500);
        });
      }
      lastDetectionAt = performance.now();
    })().catch((error) => {
      initPromise = null;
      throw error;
    });

    return initPromise;
  }

  function stopDetection() {
    if (currentModel && typeof currentModel.detectStop === "function") {
      try {
        currentModel.detectStop();
      } catch (error) {
        console.warn("감지 중지 실패", error);
      }
    }
    currentModel = null;
    currentType = null;
  }

  async function load(type) {
    if (MOCK) {
      currentType = type;
      return;
    }
    await init();
    if (currentType === type) return;

    stopDetection();
    latest = { poses: [], hands: [] };

    if (!models[type]) {
      if (type === "body") {
        models[type] = await ml5.bodyPose({ flipped: true });
      } else if (type === "hand") {
        models[type] = await ml5.handPose({ flipped: true, maxHands: 1 });
      } else {
        throw new Error("알 수 없는 모델 타입입니다: " + type);
      }
    }

    currentModel = models[type];
    currentType = type;

    if (type === "body") {
      currentModel.detectStart(video, (results) => {
        latest.poses = Array.isArray(results) ? results : [];
        lastDetectionAt = performance.now();
      });
    } else if (type === "hand") {
      currentModel.detectStart(video, (results) => {
        latest.hands = Array.isArray(results) ? results : [];
        lastDetectionAt = performance.now();
      });
    }
  }

  function stop() {
    stopDetection();
    latest = { poses: [], hands: [] };
  }

  function release() {
    if (MOCK) {
      latest = { poses: [], hands: [] };
      currentType = null;
      return;
    }
    stop();
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (error) {
          console.warn("카메라 종료 실패", error);
        }
      });
    }
    stream = null;
    initPromise = null;
    video.srcObject = null;
  }

  function getPose() {
    if (MOCK) return mockPose();
    return latest.poses.length ? latest.poses[0] : null;
  }

  function getHand() {
    if (MOCK) return mockHand();
    return latest.hands.length ? latest.hands[0] : null;
  }

  function getPoint(pose, name) {
    if (!pose) return null;
    if (pose[name]) return pose[name];
    if (Array.isArray(pose.keypoints)) {
      return pose.keypoints.find((keypoint) => keypoint.name === name) || null;
    }
    return null;
  }

  function norm(keypoint) {
    if (!keypoint) return null;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    return {
      x: keypoint.x / width,
      y: keypoint.y / height,
      confidence: keypoint.confidence ?? 1,
    };
  }

  function handPoint(hand) {
    if (!hand) return null;
    const tip =
      hand.index_finger_tip ||
      (Array.isArray(hand.keypoints) ? hand.keypoints[8] : null);
    return norm(tip);
  }

  function handWrist(hand) {
    if (!hand) return null;
    const wrist =
      hand.wrist || (Array.isArray(hand.keypoints) ? hand.keypoints[0] : null);
    return norm(wrist);
  }

  function msSinceDetection() {
    return performance.now() - lastDetectionAt;
  }

  return {
    init,
    load,
    stop,
    release,
    getPose,
    getHand,
    getPoint,
    norm,
    handPoint,
    handWrist,
    msSinceDetection,
    video,
  };
})();
