import { validateTeacher, toTeacherInput } from './TeachersAdminRules';

const VALID = {
  name: 'Ana Pérez',
  shortName: 'Ana',
  bio: 'Bailarina.',
  facebookUrl: '',
  instagramUrl: 'https://instagram.com/ana',
  tiktokUrl: '',
  birthDate: '1990',
  achievements: [{ title: 'Campeona', year: '2019' }],
};

describe('validateTeacher', () => {
  it('accepts a complete teacher, with a bare year or a full date as birth date', () => {
    expect(validateTeacher(VALID, [])).toEqual({});
    expect(validateTeacher({ ...VALID, birthDate: '1990-05-01' }, [])).toEqual({});
    expect(validateTeacher({ ...VALID, birthDate: '' }, [])).toEqual({});
  });

  it.each([
    ['1990-02-30'],
    ['90'],
    ['1990-5-1'],
  ])('rejects the birth date %s', (birthDate) => {
    expect(validateTeacher({ ...VALID, birthDate }, [])).toHaveProperty('birthDate');
  });

  it.each([
    [`${'java'}script:alert(1)`],
    ['ftp://example.test/x'],
    ['instagram.com/ana'],
    [`https://example.test/${'a'.repeat(500)}`],
  ])('rejects the social URL %s', (instagramUrl) => {
    expect(validateTeacher({ ...VALID, instagramUrl }, [])).toHaveProperty('instagramUrl');
  });

  it('requires a name that gives an id, and refuses an id that already exists when creating', () => {
    expect(validateTeacher({ ...VALID, name: '  ' }, [])).toHaveProperty('name');
    expect(validateTeacher({ ...VALID, name: '!!!' }, [])).toHaveProperty('name');
    expect(validateTeacher(VALID, [{ id: 'ana-perez' }])).toHaveProperty('name');
    // Editing keeps the id, so the same name is not a duplicate.
    expect(validateTeacher(VALID, [{ id: 'ana-perez' }], 'ana-perez')).toEqual({});
  });

  it('checks the lengths of the short name and the bio, and the rows of achievements', () => {
    expect(validateTeacher({ ...VALID, shortName: 'a'.repeat(61) }, [])).toHaveProperty('shortName');
    expect(validateTeacher({ ...VALID, bio: 'a'.repeat(4001) }, [])).toHaveProperty('bio');
    expect(validateTeacher({ ...VALID, achievements: [{ title: ' ', year: '' }] }, [])).toHaveProperty('achievements');
    expect(validateTeacher({ ...VALID, achievements: [{ title: 'x', year: '19' }] }, [])).toHaveProperty('achievements');
    expect(validateTeacher({ ...VALID, achievements: [{ title: 'x', year: '' }] }, [])).toEqual({});
  });
});

describe('toTeacherInput', () => {
  it('trims, turns empty optional fields into null and years into numbers', () => {
    expect(toTeacherInput({ ...VALID, name: ' Ana Pérez ', birthDate: '' })).toEqual({
      name: 'Ana Pérez',
      shortName: 'Ana',
      bio: 'Bailarina.',
      facebookUrl: null,
      instagramUrl: 'https://instagram.com/ana',
      tiktokUrl: null,
      birthDate: null,
      achievements: [{ title: 'Campeona', year: 2019 }],
    });
  });
});
