// Tilting a card with the phone. Android sends the tilt by itself. An iPhone only does after a question, and only when it is
// asked from inside a tap, so it hangs on a switch in the settings (`prefs.tilt`) and nobody meets the question by surprise.
const D = () => (typeof window === 'undefined' ? null : window.DeviceOrientationEvent);
export const tiltAsks = () => typeof D()?.requestPermission === 'function';
// Call it from a tap. True once the phone sends its tilt. An iPhone forgets the answer when the browser is closed.
export async function askTilt() { if (!tiltAsks()) return !!D(); try { return (await D().requestPermission()) === 'granted'; } catch { return false; } }
