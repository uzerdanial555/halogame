import { beforeAll, expect, it } from 'vitest';

/** Just enough browser for the thumb sticks. */
const target = () => Object.assign(new EventTarget(), { setPointerCapture() { /* not needed */ } }) as unknown as HTMLElement;
const touch = (type: string, id: number, x: number, y: number) => Object.assign(new Event(type, { cancelable: true }), { pointerId: id, pointerType: 'touch', clientX: x, clientY: y });
beforeAll(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: true }), document: new EventTarget(), innerWidth: 776, innerHeight: 328, addEventListener() { /* window */ } }); });

// iPhones give touches negative ids; the truck once ignored them while the stick on screen still moved.
it.each([[1, 2], [0, 5], [-1, -2], [-1093471, -55]])('both sticks work with touch ids %i and %i', async (a, b) => {
  const { Input } = await import('../src/input'), pad = target(), input = new Input(pad, target(), target()); input.enabled = true;
  pad.dispatchEvent(touch('pointerdown', a, 208, 237)); pad.dispatchEvent(touch('pointermove', a, 262, 237)); pad.dispatchEvent(touch('pointerdown', b, 680, 237));
  expect(input.read(0.016)).toMatchObject({ steer: 1, firing: true });
  pad.dispatchEvent(touch('pointermove', a, 150, 237)); expect(input.read(0.016).steer).toBeLessThan(-0.9);
  pad.dispatchEvent(touch('pointerup', a, 150, 237)); pad.dispatchEvent(touch('pointerup', b, 680, 237));
  expect(input.read(0.016)).toMatchObject({ steer: 0, firing: false });
});
