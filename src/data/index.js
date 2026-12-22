/**
 * The days of the week, in the order they are shown. `weekday` is the number of
 * Date#getDay(): it does not follow that order.
 */
export const days = Object.freeze([
  {
    id: 'lunes', name: 'Lunes', shortName: 'Lun', weekday: 1,
  },
  {
    id: 'martes', name: 'Martes', shortName: 'Mar', weekday: 2,
  },
  {
    id: 'miercoles', name: 'Miércoles', shortName: 'Mié', weekday: 3,
  },
  {
    id: 'jueves', name: 'Jueves', shortName: 'Jue', weekday: 4,
  },
  {
    id: 'viernes', name: 'Viernes', shortName: 'Vie', weekday: 5,
  },
  {
    id: 'sabado', name: 'Sábado', shortName: 'Sáb', weekday: 6,
  },
  {
    id: 'domingo', name: 'Domingo', shortName: 'Dom', weekday: 0,
  },
].map(Object.freeze));

export default days;
