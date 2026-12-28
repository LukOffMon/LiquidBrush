-- Liquid · v134: la sesión ya no se cierra sola cuando se pierde la respuesta de /renovar
-- NULL = nadie ha usado todavía el pase de la última renovación: quien llega con el token anterior es el
-- mismo dispositivo, que no recibió el nuevo. 1 = ya se usó: el token anterior solo lo tendría un ladrón.
ALTER TABLE sesiones ADD COLUMN usada INTEGER;
