// Shared zero-React-render mutable state for multi-touch mobile input.
// Read directly inside PlayerController useFrame alongside keyboard/mouse inputs.
export const mobileInput = {
  moveX: 0, // -1 (left) .. +1 (right)
  moveY: 0, // -1 (backward) .. +1 (forward)
  magnitude: 0, // 0 .. 1 analog strength
  runHeld: false,
  runLatched: false,
  crouchLatched: false,
  jumpPressed: false,
  aimToggled: false,
  surfaceHeld: false, // Space / Swim Up / Climb Out
  diveHeld: false, // Ctrl / Dive
  camDeltaX: 0,
  camDeltaY: 0,
};

export function consumeMobileCameraDelta(): { dx: number; dy: number } {
  const dx = mobileInput.camDeltaX;
  const dy = mobileInput.camDeltaY;
  mobileInput.camDeltaX = 0;
  mobileInput.camDeltaY = 0;
  return { dx, dy };
}

export function resetMobileInput() {
  mobileInput.moveX = 0;
  mobileInput.moveY = 0;
  mobileInput.magnitude = 0;
  mobileInput.runHeld = false;
  mobileInput.jumpPressed = false;
  mobileInput.surfaceHeld = false;
  mobileInput.diveHeld = false;
  mobileInput.camDeltaX = 0;
  mobileInput.camDeltaY = 0;
}
