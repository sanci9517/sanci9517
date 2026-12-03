/* Shared pure public form input rules. The FORM server remains authoritative;
 * the browser uses the same rules for accessible, immediate validation. */
export const MAX_FORM_EMAIL_LENGTH=254;
export const validHttpUrlFieldValue = (value) => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
};

export const validPhoneFieldValue = (value) => {
  // Phone formatting varies by country; accept common display punctuation
  // without imposing a country-specific numbering plan.
  if (!/^[+0-9(). -]+$/.test(value) || !/[0-9]/.test(value)) return false;
  if (value.includes("+") && (value[0] !== "+" || value.indexOf("+") !== value.lastIndexOf("+"))) return false;
  let depth = 0;
  for (const character of value) {
    if (character === "(") {
      if (depth !== 0) return false;
      depth = 1;
    } else if (character === ")") {
      if (depth !== 1) return false;
      depth = 0;
    }
  }
  return depth === 0;
};

export const validEmailFieldValue = (value) => {
  if (value.length > MAX_FORM_EMAIL_LENGTH) return false;
  const separator = value.indexOf("@");
  if (separator <= 0 || separator !== value.lastIndexOf("@")) return false;
  const local = value.slice(0, separator);
  const domain = value.slice(separator + 1);
  if (local.length > 64 || !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) || /(^\.|\.\.|\.$)/.test(local)) return false;
  if (domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label => label.length > 63 || !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label))) return false;
  const topLevel = labels.at(-1);
  return /^[A-Za-z]{2,63}$/.test(topLevel) || /^xn--[A-Za-z0-9](?:[A-Za-z0-9-]{0,57}[A-Za-z0-9])?$/.test(topLevel);
};
