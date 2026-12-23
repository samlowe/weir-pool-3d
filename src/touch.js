/* Touch driving: a steering slider under the left thumb and a throttle under the right, both springing back to neutral. */
WeirPool.createTouchControls = (onDrive) => {
  const { clamp } = WeirPool.util;
  const DEAD_ZONE = 0.1;
  const narrowScreen = window.matchMedia("(max-width: 760px)");

  /**
   * Make an element a one-pointer slider that reads -1 to 1 about its centre.
   *
   * Args:
   *   id: id of the slider element, which holds the knob as a child.
   *   isVertical: true to read upwards, false to read rightwards.
   *   describe: turns a value into the text read out by screen readers.
   *
   * Returns:
   *   An object with value() and release().
   */
  function createSlider(id, isVertical, describe) {
    const track = document.getElementById(id);
    const knob = track.querySelector(".knob");
    let pointer = null;
    let value = 0;

    /** Move the knob and announce the new value. */
    function show(next) {
      value = next;
      track.style.setProperty("--value", next.toFixed(3));
      track.setAttribute("aria-valuenow", String(Math.round(next * 100)));
      track.setAttribute("aria-valuetext", describe(Math.round(next * 100)));
    }

    /** Read the value under the pointer and take the helm. */
    function follow(event) {
      const box = track.getBoundingClientRect();
      const offset = isVertical
        ? box.top + box.height / 2 - event.clientY
        : event.clientX - box.left - box.width / 2;
      const travel =
        (isVertical ? box.height - knob.offsetHeight : box.width - knob.offsetWidth) / 2 || 1;
      const raw = clamp(offset / travel, -1, 1);
      onDrive();
      show(Math.sign(raw) * Math.max(0, (Math.abs(raw) - DEAD_ZONE) / (1 - DEAD_ZONE)));
    }

    /** Let go, returning to neutral. */
    function release() {
      pointer = null;
      show(0);
    }

    track.addEventListener("pointerdown", (event) => {
      if (pointer !== null || event.button !== 0) return;
      event.preventDefault();
      pointer = event.pointerId;
      track.setPointerCapture(pointer);
      follow(event);
    });
    track.addEventListener("pointermove", (event) => event.pointerId === pointer && follow(event));
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      track.addEventListener(type, (event) => event.pointerId === pointer && release());
    }
    show(0);
    return { value: () => value, release };
  }

  const steering = createSlider("steering", false, (percent) =>
    percent ? `${Math.abs(percent)}% to ${percent > 0 ? "starboard" : "port"}` : "Straight ahead",
  );
  const throttle = createSlider("throttle", true, (percent) =>
    percent ? `${Math.abs(percent)}% ${percent > 0 ? "ahead" : "astern"}` : "Neutral",
  );

  /** Return both controls to neutral. */
  function release() {
    steering.release();
    throttle.release();
  }

  /** Choose the compact layout for touch screens and narrow windows. */
  function fitLayout() {
    document.body.classList.toggle(
      "compact",
      narrowScreen.matches || document.body.classList.contains("touch"),
    );
  }

  /** Show the touch controls from now on. */
  function enableTouch() {
    document.body.classList.add("touch");
    fitLayout();
  }

  /** Stop the browser's own gesture or menu from interrupting driving. */
  function suppress(event) {
    if (document.body.classList.contains("touch")) event.preventDefault();
  }

  /** Make a button work when tapped while a thumb is driving, as browsers only send click for the first finger down. */
  function allowSecondFingerTap(button) {
    let pressedAt = -Infinity;
    button.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "touch" || event.isPrimary) return;
      if (document.elementFromPoint(event.clientX, event.clientY) !== button) return;
      button.click();
      pressedAt = event.timeStamp;
    });
    button.addEventListener(
      "click",
      (event) =>
        event.isTrusted && event.timeStamp - pressedAt < 500 && event.stopImmediatePropagation(),
      { capture: true },
    );
  }

  for (const button of document.querySelectorAll("button")) allowSecondFingerTap(button);
  if (window.matchMedia("(pointer: coarse)").matches) enableTouch();
  else fitLayout();
  narrowScreen.addEventListener("change", fitLayout);
  window.addEventListener(
    "pointerdown",
    (event) => event.pointerType === "touch" && enableTouch(),
    { capture: true },
  );
  for (const type of ["contextmenu", "gesturestart"]) document.addEventListener(type, suppress);
  for (const type of ["blur", "pagehide"]) window.addEventListener(type, release);
  document.addEventListener("visibilitychange", release);
  window.matchMedia("(orientation: portrait)").addEventListener("change", release);

  return {
    /** Current demand in the sense the dynamics use, where positive steering is to port. */
    controls: () => ({ throttle: throttle.value(), steering: 0 - steering.value() }),
    release,
  };
};
