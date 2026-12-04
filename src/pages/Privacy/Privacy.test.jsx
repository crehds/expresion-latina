import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SessionContext from '../../features/accounts/composition/SessionProvider';
import { CURRENT_NOTICE_VERSION } from '../../features/accounts/domain/noticeVersion';
import BackendContext from '../../shared/backend/BackendContext';
import Privacy from './Privacy';

const SECTIONS = [
  'Quién es responsable',
  'Qué datos guardamos',
  'Para qué los usamos',
  'Quién puede verlos',
  'Dónde se guardan',
  'Cuánto tiempo los conservamos',
  'Tus derechos',
  'Cambios en este aviso',
];

// The page needs no provider at all, which is part of what these tests prove.
const renderPrivacy = () => render(<Privacy />, { wrapper: MemoryRouter });

// The part of the page under one level-2 heading.
const section = (name) => within(
  screen.getByRole('heading', { level: 2, name }).closest('section'),
);

// The text of the items of the list under one heading.
const itemsOf = (name) => section(name).getAllByRole('listitem').map((item) => item.textContent);

describe('Privacy', () => {
  describe('structure', () => {
    it('has one level-1 heading and the notice version right under the title', () => {
      renderPrivacy();

      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(screen.getByRole('heading', { level: 1, name: 'Aviso de privacidad' }))
        .toBeInTheDocument();
      expect(screen.getByText(`Versión ${CURRENT_NOTICE_VERSION}`)).toBeInTheDocument();
    });

    it('is the main landmark of the page', () => {
      renderPrivacy();

      expect(screen.getByRole('main')).toContainElement(
        screen.getByRole('heading', { level: 1, name: 'Aviso de privacidad' }),
      );
    });

    it('has one level-2 heading per section, in the order of the notice, and no deeper ones', () => {
      renderPrivacy();

      const headings = screen.getAllByRole('heading').filter((heading) => heading.tagName !== 'H1');

      expect(headings.map((heading) => heading.tagName)).toEqual(SECTIONS.map(() => 'H2'));
      expect(headings.map((heading) => heading.textContent)).toEqual(SECTIONS);
    });

    it('puts every section in a section element, under its own heading', () => {
      renderPrivacy();

      SECTIONS.forEach((name) => {
        const heading = screen.getByRole('heading', { level: 2, name });
        expect(heading.closest('section')).not.toBeNull();
        expect(heading.closest('section').querySelectorAll('h2')).toHaveLength(1);
      });
    });

    it('lists what is a list: every list item is in a real list', () => {
      const { container } = renderPrivacy();

      const lists = screen.getAllByRole('list');
      expect(lists.length).toBeGreaterThanOrEqual(6);
      container.querySelectorAll('li').forEach((item) => {
        expect(item.parentElement.tagName).toBe('UL');
      });
      ['Qué datos guardamos', 'Para qué los usamos', 'Quién puede verlos', 'Dónde se guardan', 'Cuánto tiempo los conservamos']
        .forEach((name) => {
          expect(section(name).getAllByRole('list').length).toBeGreaterThanOrEqual(1);
        });
      // Lists: an account, a person registered without one, a single-class sign-up.
      expect(section('Qué datos guardamos').getAllByRole('list')).toHaveLength(3);
    });
  });

  describe('who is responsible', () => {
    it('names the academy as the controller and its email as the contact, with no placeholder left', () => {
      renderPrivacy();

      expect(section('Quién es responsable').getByText('Responsable de tus datos: Expresión Latina S.A.C.'))
        .toBeVisible();
      expect(section('Quién es responsable').getByText('Contacto: expresionlatina@gmail.com.'))
        .toBeVisible();
      expect(screen.getByRole('main').textContent).not.toMatch(/\[RESPONSABLE\]|\[CONTACTO\]/);
    });
  });

  describe('the data kept', () => {
    it('lists the email and the hashed password, the name, the consent, Google, the paid periods and the confirmations', () => {
      renderPrivacy();

      const text = itemsOf('Qué datos guardamos').join('\n');

      expect(text).toMatch(/correo/);
      expect(text).toMatch(/contraseña/);
      expect(text).toMatch(/hash/);
      expect(text).toMatch(/nombre completo/);
      expect(text).toMatch(/consentimiento/);
      expect(text).toMatch(/versión de este aviso/);
      expect(text).toMatch(/Google/);
      expect(text).toMatch(/periodos pagados/);
      expect(text).toMatch(/confirmaciones de asistencia/);
    });

    it('says only a hash of the password is kept, not the password itself', () => {
      renderPrivacy();

      const [accountItem] = itemsOf('Qué datos guardamos');

      expect(accountItem).toMatch(/solo una versión protegida/);
      expect(accountItem).toMatch(/hash/);
      expect(accountItem).toMatch(/no la contraseña/);
    });

    it('lists the absences and make-ups the academy records, for members and for people without an account', () => {
      renderPrivacy();

      const items = itemsOf('Qué datos guardamos');

      // One item in the account list and one in the list of people without an account (S8).
      expect(items.filter((item) => /faltas a clase y tus recuperaciones/.test(item))).toHaveLength(2);
    });

    it('names the sign-in and session dates the two-year rule looks at', () => {
      renderPrivacy();

      const text = itemsOf('Qué datos guardamos').join('\n');

      expect(text).toMatch(/fechas de tus ingresos/);
      expect(text).toMatch(/renovación de tu sesión/);
    });

    it('lists the phone, the DNI, the marketing consent with its date and who recorded it, the enrollments and their payments', () => {
      renderPrivacy();

      const [accountList] = section('Qué datos guardamos').getAllByRole('list');
      const text = within(accountList).getAllByRole('listitem').map((item) => item.textContent).join('\n');

      expect(text).toMatch(/teléfono/);
      expect(text).toMatch(/DNI/);
      expect(text).toMatch(/novedades y promociones/);
      expect(text).toMatch(/quién lo registró/);
      expect(text).toMatch(/retiras/);
      expect(text).toMatch(/inscripciones a cursos y paquetes/);
      expect(text).toMatch(/clases que incluyen/);
      expect(text).toMatch(/monto, medio de pago y fecha/);
    });

    it('says the academy may register a person without an account, and what it keeps then', () => {
      renderPrivacy();

      expect(section('Qué datos guardamos').getByText(/registrarte sin cuenta/)).toBeInTheDocument();
      const [, personList] = section('Qué datos guardamos').getAllByRole('list');
      const text = within(personList).getAllByRole('listitem').map((item) => item.textContent).join('\n');

      expect(text).toMatch(/nombre y apellido/);
      expect(text).toMatch(/teléfono, tu DNI y tu correo/);
      expect(text).toMatch(/inscripciones y sus pagos/);
      expect(text).toMatch(/novedades y promociones/);
      expect(text).toMatch(/si lo retiras, la fecha del retiro/);
      expect(text).toMatch(/fecha en que se registró o cambió/);
      expect(text).toMatch(/mismo correo/);
    });
  });

  describe('what the data is for', () => {
    it('lists the account, the payments and the membership, and the number of people in each class', () => {
      renderPrivacy();

      const text = itemsOf('Para qué los usamos').join('\n');

      expect(text).toMatch(/cuenta/);
      expect(text).toMatch(/inscripciones/);
      expect(text).toMatch(/pagos/);
      expect(text).toMatch(/membresía/);
      expect(text).toMatch(/cuántas personas asisten a cada clase/);
      expect(text).toMatch(/faltas y tus recuperaciones en las clases de tus cursos/);
    });

    it('sends novelties and promotions by WhatsApp or email only with the marketing consent, which can be withdrawn', () => {
      renderPrivacy();

      const marketing = itemsOf('Para qué los usamos').find((item) => /novedades/.test(item));

      expect(marketing).toMatch(/novedades y promociones de la academia por WhatsApp o correo/);
      expect(marketing).toMatch(/solo si lo aceptaste/);
      expect(marketing).toMatch(/retirar/);
    });
  });

  describe('who can see the data', () => {
    it('says the member sees their own, and the administrators the directory, the periods and the attendee lists', () => {
      renderPrivacy();

      const text = itemsOf('Quién puede verlos').join('\n');

      expect(text).toMatch(/Tú ves tus propios datos/);
      expect(text).toMatch(/administradores de la academia/);
      expect(text).toMatch(/directorio de personas/);
      expect(text).toMatch(/con y sin cuenta/);
      expect(text).toMatch(/teléfono y DNI/);
      expect(text).toMatch(/inscripciones y sus pagos/);
      expect(text).toMatch(/periodos pagados/);
      expect(text).toMatch(/listas de asistentes/);
      expect(text).toMatch(/faltas y recuperaciones/);
    });

    it('says the academy teachers see only the names and the attendance of their own students, and nobody else sees them', () => {
      renderPrivacy();

      const text = itemsOf('Quién puede verlos').join('\n');

      // S6: names and attendance, read-only, no contact data.
      expect(text).toMatch(/profesores de la academia ven solo los nombres de los alumnos de sus clases y su asistencia/);
      expect(text).toMatch(/No ven tu correo, tu teléfono ni tu DNI/);
      expect(text).not.toMatch(/profesores no tienen acceso/);
      expect(text).toMatch(/Ninguna otra persona que use el sitio/);
    });
  });

  describe('where the data is kept', () => {
    it('names Supabase in Northern Virginia, Vercel, Google and an email delivery service', () => {
      renderPrivacy();

      const items = itemsOf('Dónde se guardan');
      const text = items.join('\n');

      expect(text).toMatch(/Supabase/);
      // The hosted project's region is us-east-1 (owner, 2026-10-25).
      expect(text).toMatch(/Virginia del Norte \(Estados Unidos\)/);
      expect(text).not.toMatch(/São Paulo/);
      expect(text).toMatch(/Vercel/);
      expect(text).toMatch(/Google/);
      expect(text).toMatch(/servicio de envío de correo electrónico/);
      expect(items).toHaveLength(5);
    });
  });

  describe('single-class sign-ups without an account (2026-12-04)', () => {
    it('lists the data a guest sign-up keeps: names, WhatsApp or email, the marketing choice and the accepted versions', () => {
      renderPrivacy();

      const datos = section('Qué datos guardamos');

      expect(datos.getByText(/te inscribes a una clase suelta sin crear una cuenta/)).toBeInTheDocument();
      const text = datos.getAllByRole('list')[2].textContent;
      expect(text).toMatch(/nombre y apellido/);
      expect(text).toMatch(/WhatsApp o tu correo/);
      expect(text).toMatch(/novedades y promociones/);
      expect(text).toMatch(/versión de este aviso y de los términos y condiciones/);
    });

    it('says why it is used and how long it is kept, with the figure of the retention terms', () => {
      renderPrivacy();

      expect(itemsOf('Para qué los usamos').join('\n')).toMatch(/inscripción a una clase suelta/);
      expect(section('Qué datos guardamos').getByText(/misma regla que a una persona registrada sin cuenta: 2 años/)).toBeInTheDocument();
    });

    it('says Cloudflare Turnstile checks the sender is a person and Cloudflare processes technical data of the device', () => {
      renderPrivacy();

      const where = itemsOf('Dónde se guardan').join('\n');
      const purposes = itemsOf('Para qué los usamos').join('\n');

      expect(where).toMatch(/Cloudflare Turnstile/);
      expect(where).toMatch(/Cloudflare procesa datos técnicos de tu dispositivo/);
      expect(purposes).toMatch(/Cloudflare Turnstile/);
      expect(purposes).toMatch(/es una persona/);
    });
  });

  describe('how long the data is kept', () => {
    it('states the terms, with the figures of the retention terms', () => {
      renderPrivacy();

      const items = itemsOf('Cuánto tiempo los conservamos');

      expect(items).toHaveLength(7);
      expect(items[0]).toMatch(/consentimiento/);
      expect(items[0]).toMatch(/24 horas/);
      expect(items[1]).toMatch(/correo/);
      expect(items[1]).toMatch(/7 días/);
      expect(items[2]).toMatch(/2 años/);
      expect(items[2]).toMatch(/ingreses/);
      expect(items[2]).toMatch(/renueves tu sesión/);
      expect(items[2]).toMatch(/pagos, inscripciones ni asistencia registrados/);
      // S8: a linked teacher's account is kept while the link lasts.
      expect(items[2]).toMatch(/vinculada a un profesor de la academia, no se elimina por inactividad mientras siga vinculada/);
      expect(items[3]).toMatch(/sin cuenta/);
      expect(items[3]).toMatch(/2 años sin inscripciones, pagos, asistencia ni cambios en tus datos/);
      expect(items[4]).toMatch(/confirmaciones de asistencia/);
      expect(items[4]).toMatch(/30 días después de la fecha de la clase/);
    });

    it('says what deleting an account removes at once, and that enrollments and their payments stay with nothing that names you', () => {
      renderPrivacy();

      const items = itemsOf('Cuánto tiempo los conservamos');

      expect(items[5]).toMatch(/de inmediato/);
      expect(items[5]).toMatch(/periodos pagados/);
      expect(items[5]).toMatch(/confirmaciones de asistencia/);
      expect(items[5]).not.toMatch(/tus pagos/);
      expect(items[6]).toMatch(/inscripciones, sus pagos y su asistencia no se borran/);
      expect(items[6]).toMatch(/sin tu nombre ni ningún otro dato tuyo/);
      expect(items[6]).toMatch(/persona registrada sin cuenta/);
    });
  });

  describe('the rights of the member', () => {
    it('names access, rectification, cancellation and opposition, and the contact to write to', () => {
      renderPrivacy();

      const text = section('Tus derechos').getByText(/acceso/).textContent;

      expect(text).toMatch(/acceso, rectificación, cancelación y oposición/);
      expect(text).toMatch(/escribe a expresionlatina@gmail\.com\./);
    });

    it('says the account can be deleted from "Mi cuenta" and links there, as the mockup draws it', () => {
      renderPrivacy();

      expect(section('Tus derechos').getByText(/«Mi cuenta»/)).toBeInTheDocument();
      expect(section('Tus derechos').getByRole('link', { name: 'Ir a Mi cuenta' })).toHaveAttribute('href', '/account');
    });
  });

  describe('changes to the notice', () => {
    it('says the member accepts the new notice when signing in, and that declining deletes the account', () => {
      renderPrivacy();

      const text = section('Cambios en este aviso').getByText(/aceptes de nuevo/).textContent;

      expect(text).toMatch(/cuando ingreses/);
      expect(text).toMatch(/eliminaremos tu cuenta/);
    });
  });

  describe('the backend', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('is never asked for anything, and the session is not started', () => {
      const touched = [];
      const auth = new Proxy({}, {
        get: (_target, name) => {
          touched.push(String(name));
          return vi.fn();
        },
      });
      const session = {
        status: 'idle',
        session: null,
        profile: null,
        errorCode: null,
        start: vi.fn(),
        refresh: vi.fn(),
        signOut: vi.fn(),
      };
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      render(
        <MemoryRouter>
          <BackendContext.Provider value={{ enabled: true, services: { auth } }}>
            <SessionContext.Provider value={session}>
              <Privacy />
            </SessionContext.Provider>
          </BackendContext.Provider>
        </MemoryRouter>,
      );

      expect(screen.getByRole('heading', { level: 1, name: 'Aviso de privacidad' }))
        .toBeInTheDocument();
      expect(touched).toEqual([]);
      expect(session.start).not.toHaveBeenCalled();
      expect(session.refresh).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
