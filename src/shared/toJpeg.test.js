import toJpeg from './toJpeg';

const FILE = new File(['x'], 'foto.png', { type: 'image/png' });

// jsdom has no image decoder nor canvas: these stand in for the browser's.
function browser({ width, height, blob = new Blob(['jpeg'], { type: 'image/jpeg' }) }) {
  const context = { fillRect: vi.fn(), drawImage: vi.fn() };
  const canvas = {
    getContext: () => context,
    toBlob: vi.fn((done) => done(blob)),
  };
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn(async () => bitmap));
  vi.spyOn(document, 'createElement').mockReturnValue(canvas);
  return { canvas, context, bitmap };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('toJpeg', () => {
  it('reduces a big photo to 1080 pixels on its longest side, keeping its shape', async () => {
    const { canvas, context, bitmap } = browser({ width: 3000, height: 4000 });

    expect((await toJpeg(FILE)).type).toBe('image/jpeg');
    expect([canvas.width, canvas.height]).toEqual([810, 1080]);
    expect(context.drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 810, 1080);
    expect(canvas.toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.85);
  });

  it('does not enlarge a small one', async () => {
    const { canvas } = browser({ width: 300, height: 200 });

    await toJpeg(FILE);

    expect([canvas.width, canvas.height]).toEqual([300, 200]);
  });

  it('fails when the browser cannot make the image', async () => {
    browser({ width: 300, height: 200, blob: null });

    await expect(toJpeg(FILE)).rejects.toThrow();
  });
});
