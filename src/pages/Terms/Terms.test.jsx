import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Terms from './Terms';

const renderTerms = () => render(<Terms />, { wrapper: MemoryRouter });

describe('Terms (draft)', () => {
  it('is marked as a draft the academy writes, with no date', () => {
    renderTerms();

    expect(screen.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeInTheDocument();
    expect(screen.getByText('Versión: borrador sin fecha')).toBeInTheDocument();
    const note = screen.getByRole('note');
    expect(within(note).getByText('Borrador: la academia escribe este texto')).toBeInTheDocument();
    expect(within(note).getByText('Lo que ves entre corchetes lo reemplaza la academia antes de publicar.')).toBeInTheDocument();
  });

  it('has the five sections, each linked from the index', () => {
    renderTerms();

    const titles = ['Inscripciones y pagos', 'Clases sueltas', 'Política de devoluciones', 'Cambios en las clases', 'Contacto'];
    titles.forEach((title) => {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
      expect(within(screen.getByRole('navigation', { name: 'En estos términos' }))
        .getByRole('link', { name: title })).toHaveAttribute('href', expect.stringMatching(/^#/));
    });
  });

  it('says what a single class is and how places work, word for word', () => {
    renderTerms();

    expect(screen.getByText('Una clase suelta es una sola clase, con su fecha, hora, profesor y precio. Puedes inscribirte sin crear una cuenta.')).toBeInTheDocument();
    expect(screen.getByText('Cada clase tiene un número de lugares. Las inscripciones pendientes y las confirmadas ocupan un lugar. Una inscripción rechazada o vencida lo libera.')).toBeInTheDocument();
    expect(screen.getByText('Una inscripción queda pendiente hasta que la academia registra tu pago. El pago se hace fuera de la web, por QR, transferencia o en efectivo en la academia.')).toBeInTheDocument();
  });

  it('keeps the academy placeholders in brackets', () => {
    renderTerms();

    expect(screen.getByText('[Texto de la academia: cuándo se devuelve el pago de una clase suelta, de un curso o de un paquete, y cómo se pide.]')).toBeInTheDocument();
    expect(screen.getByText('Escríbenos por WhatsApp al [número] o a [correo de la academia].')).toBeInTheDocument();
  });
});
