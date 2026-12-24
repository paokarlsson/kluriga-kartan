// Sparar och läser JSON i webbläsaren (localStorage).

export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null; // ingen lagring eller trasig sparning
  }
}

// null tar bort det sparade.
export function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Inte viktigt om det inte går att spara.
  }
}
