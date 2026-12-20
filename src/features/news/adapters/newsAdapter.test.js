import { createNewsAdapter } from './newsAdapter';

const imageUrl = (bucket, path) => `https://cdn.test/${bucket}/${path}`;

describe('createNewsAdapter', () => {
  it('reads the posters visible today, newest start first, with their image URL', async () => {
    const fetchRows = vi.fn().mockResolvedValue([
      {
        id: 'a', image_path: 'a.jpg', description: 'Fiesta', show_from: '2026-11-25', show_until: '2026-12-19',
      },
      {
        id: 'b', image_path: 'b.png', description: 'Verano', show_from: '2026-12-01', show_until: null,
      },
    ]);
    const adapter = createNewsAdapter(fetchRows, imageUrl);

    expect(await adapter.listVisible()).toEqual({
      ok: true,
      data: [
        {
          id: 'b', imagePath: 'b.png', url: 'https://cdn.test/news/b.png', description: 'Verano', showFrom: '2026-12-01', showUntil: null,
        },
        {
          id: 'a', imagePath: 'a.jpg', url: 'https://cdn.test/news/a.jpg', description: 'Fiesta', showFrom: '2026-11-25', showUntil: '2026-12-19',
        },
      ],
    });
    expect(fetchRows).toHaveBeenCalledWith('news', 'id, image_path, description, show_from, show_until');
  });

  it('turns a failed read into a result code', async () => {
    const adapter = createNewsAdapter(vi.fn().mockRejectedValue(new TypeError('Failed to fetch')), imageUrl);

    expect(await adapter.listVisible()).toEqual({ ok: false, code: 'NETWORK' });
  });
});
