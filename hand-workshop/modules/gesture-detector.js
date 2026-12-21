let fingerSwipeCandidate = null;
let restingFingerAngle = null;

function resetFingerSwipeDetector() {
  fingerSwipeCandidate = null;
  restingFingerAngle = null;
}

function detectFingerSwipe(sample, settings, armed = true) {
  const middleAxis=sample.pairs.find(p=>p.base===9);
  const verticalMotion=middleAxis && Math.abs(middleAxis.deltaY)>Math.abs(middleAxis.deltaX);
  const threshold = (settings.rotationThreshold ?? 400)/(verticalMotion?(settings.verticalGain??1):1);
  // shortcut: palm-axis gate rejects fast finger flex seen in these clips; retune with labeled swipes.
  if (fingerSwipeCandidate && sample.at - fingerSwipeCandidate.at > 300) fingerSwipeCandidate = null;
  const pairs = sample.pairs.filter(pair => Number.isFinite(pair.velocity) && Number.isFinite(pair.deltaX) && Number.isFinite(pair.deltaY));
  const middle=pairs.find(pair=>pair.base===9 && pair.tip===12);
  if (Number.isFinite(sample.palmSpeed) && sample.palmSpeed < 250 && !fingerSwipeCandidate) {
    if(Number.isFinite(middle?.angle))restingFingerAngle=middle.angle;
    return { action: '', speed: 0, activeAxes: 0, phase: 'palm-stable' };
  }
  const confirming = fingerSwipeCandidate && sample.at - fingerSwipeCandidate.at <= 300;
  const activeThreshold = confirming ? threshold * 0.75 : threshold;
  const positive = pairs.filter(pair => pair.velocity >= activeThreshold);
  const negative = pairs.filter(pair => pair.velocity <= -activeThreshold);
  const active = positive.length >= 3 ? positive : negative.length >= 3 ? negative : [];
  const diagnostics={middleAngle:middle?.angle ?? 0,middleSpeed:middle?.velocity ?? 0,middleDeltaX:middle?.deltaX ?? 0,middleDeltaY:middle?.deltaY ?? 0};
  if (active.length < 3 || !middle) {
    if (confirming && armed) {
      const confirmed=fingerSwipeCandidate;
      fingerSwipeCandidate=null;
      return { action:confirmed.action, axis:confirmed.axis, direction:confirmed.action, speed:median(pairs.map(pair=>Math.abs(pair.velocity))), activeAxes:0, phase:'confirmed', ...diagnostics };
    }
    fingerSwipeCandidate = null;
    return { action: '', speed: median(pairs.map(pair => Math.abs(pair.velocity))), activeAxes: active.length, phase: 'below-threshold', ...diagnostics };
  }

  const deltaX = middle.deltaX;
  const deltaY = middle.deltaY;
  const currentHorizontal = Math.abs(deltaX) > Math.abs(deltaY) * 1.25;
  const currentVertical = Math.abs(deltaY) > Math.abs(deltaX) * 1.25;
  const horizontal = currentHorizontal || (!currentVertical && Number.isFinite(restingFingerAngle) && Math.abs(Math.sin(restingFingerAngle)) > Math.abs(Math.cos(restingFingerAngle)));
  const vertical = currentVertical || (!currentHorizontal && Number.isFinite(restingFingerAngle) && Math.abs(Math.sin(restingFingerAngle)) <= Math.abs(Math.cos(restingFingerAngle)));
  const axis = horizontal ? 'horizontal' : vertical ? 'vertical' : '';
  const rotationDirection=positive.length >= 3 ? 1 : -1;
  const useRestingAxis=!currentHorizontal&&!currentVertical&&Number.isFinite(restingFingerAngle);
  const matching = useRestingAxis ? active.length : axis ? active.filter(pair => Math.sign(horizontal ? pair.deltaX : pair.deltaY) === Math.sign(horizontal ? deltaX : deltaY)).length : 0;
  if (!axis || matching < 3) {
    fingerSwipeCandidate = null;
    return { action: '', speed: median(active.map(pair => Math.abs(pair.velocity))), activeAxes: active.length, phase: 'ambiguous-axis', ...diagnostics };
  }

  const action = useRestingAxis ? (horizontal ? (rotationDirection < 0 ? 'next' : 'previous') : (rotationDirection < 0 ? 'scrollUp' : 'scrollDown')) : horizontal ? (deltaX < 0 ? 'next' : 'previous') : (deltaY < 0 ? 'scrollUp' : 'scrollDown');
  if (!armed) {
    fingerSwipeCandidate = null;
    return { action: '', candidateAction: action, axis, direction: action, speed: median(active.map(pair => Math.abs(pair.velocity))), activeAxes: active.length, phase: 'candidate', ...diagnostics };
  }
  const direction = rotationDirection;
  if (fingerSwipeCandidate?.direction === direction && fingerSwipeCandidate.action === action && sample.at - fingerSwipeCandidate.at <= 300) {
    const confirmed=fingerSwipeCandidate;
    fingerSwipeCandidate = null;
    return { action:confirmed.action, axis:confirmed.axis, direction:confirmed.action, speed: median(active.map(pair => Math.abs(pair.velocity))), activeAxes: active.length, phase: 'confirmed', ...diagnostics };
  }
  fingerSwipeCandidate = { action, axis, direction, at: sample.at };
  return { action: '', candidateAction: action, axis, direction: action, speed: median(active.map(pair => Math.abs(pair.velocity))), activeAxes: active.length, phase: 'confirming', ...diagnostics };
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
