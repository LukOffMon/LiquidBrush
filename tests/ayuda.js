// v122: en el teléfono, las acciones menos usadas de una cabecera van en la hoja «⋯» (Más opciones).
// Pulsa un botón como lo haría una persona: directamente si se ve, o desde la hoja si está recogido en ella.
export async function pulsar(page, selector) {
  const boton = page.locator(selector).first();
  await boton.waitFor({ state: 'attached' });
  if (!(await boton.evaluate((b) => b.classList.contains('en-mas')))) {
    await boton.click();
    return;
  }
  const nombre = (await boton.getAttribute('aria-label')) || (await boton.textContent()).trim();
  await boton.locator('xpath=ancestor::*[.//button[contains(@class, "acc-mas")]][1]').locator('.acc-mas').click();
  await page.locator('.hoja-mas[open] .hoja-fila', { hasText: nombre }).first().click();
}
