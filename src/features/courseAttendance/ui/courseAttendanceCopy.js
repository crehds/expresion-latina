/**
 * The words every attendance-by-course screen shares (odd/tasks/business-model-d4-attendance S7,
 * S9), as the approved mockups write them: the admin's person file, the teacher's "Mis clases" and
 * the member's account. Screen-specific words stay with each screen.
 */
import { dayLabel } from '../../attendance/ui/attendanceCopy';

/** A class's state (`planClassStates`) as a word. */
export const CLASS_STATE_LABEL = {
  enrolled: 'Inscrito', attended: 'Asistió', absent: 'Falta', cancelled: 'Cancelada', postponed: 'Postergada', 'postponement-miss': 'No vino por la postergación',
};

export const NO_MAKEUPS = 'Recuperaciones: no aplican';

/** "lunes 21 de diciembre". */
export const classDay = (isoDate) => dayLabel(isoDate).replace(',', '');

/** Where an absence was recovered: "Recuperada el lunes 21 de diciembre". */
export const recoveredLine = ({ date }) => `Recuperada el ${classDay(date)}`;

/** `makeupUsage`'s answer in words: "Recuperaciones: 1 de 2 usadas", or that they do not apply. */
export const makeupUsageLine = ({ applies, used, limit }) => (
  applies ? `Recuperaciones: ${used} de ${limit} usadas` : NO_MAKEUPS
);
