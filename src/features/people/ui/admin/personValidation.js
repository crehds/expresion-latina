import * as copy from './peopleAdminCopy';

const PHONE = /^\+?\d{7,15}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Every error of the form at once (S13), by field. A person with an account keeps its name and
 * email (`hasAccount`), so those are not checked.
 */
export default function validatePerson(values, hasAccount = false) {
  const errors = {};
  if (!hasAccount && !values.firstName.trim()) errors.firstName = copy.FIRST_NAME_ERROR;
  if (!hasAccount && !values.lastName.trim()) errors.lastName = copy.LAST_NAME_ERROR;
  const phone = values.phone.replace(/[\s().-]/g, '');
  if (phone && !PHONE.test(phone)) errors.phone = copy.PHONE_ERROR;
  const dni = values.dni.trim();
  if (dni && !/^\d{8}$/.test(dni)) errors.dni = copy.DNI_ERROR;
  const email = values.email.trim();
  if (!hasAccount && email && !EMAIL.test(email)) errors.email = copy.EMAIL_ERROR;
  return errors;
}
