/**
 * How a stored phone reads on screen. The database stores Peruvian numbers as +51 and nine
 * digits; they show grouped as the mockups write them ("+51 987 654 321"). Any other number
 * shows as stored.
 */
export default function formatPhone(phone) {
  const peruvian = /^\+51(\d{3})(\d{3})(\d{3})$/.exec(phone ?? '');
  return peruvian ? `+51 ${peruvian[1]} ${peruvian[2]} ${peruvian[3]}` : phone;
}
