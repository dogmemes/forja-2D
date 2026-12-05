// Forja 2D — editor de objetos (componentes) y de scripts
'use strict';

// ===================== textos (en español) =====================
const TEAMS3 = [['npc', 'NPC', '#66f7c9'], ['jugador', 'Jugador', '#6fb8ff'], ['enemigo', 'Enemigo', '#ff7a7a'], ['neutral', 'Neutral', '#c8c8d0']];
// ---- equipos personalizados (se guardan en el juego: P.teams = [{ id, name, color }]) ----
function customTeams() { return (typeof P !== 'undefined' && P && Array.isArray(P.teams)) ? P.teams : []; }
function teamList() { return TEAMS3.concat(customTeams().map(t => [t.id, t.name, t.color || '#c8c8d0'])); }
function teamInfo(id) { return teamList().find(t => t[0] === id) || [id, id || 'Neutral', '#c8c8d0']; }
function teamsUsing(id) {
  let n = 0; const has = (v) => { if (v == null) return; if (typeof v === 'string') { if (v === id) n++; } else if (Array.isArray(v)) v.forEach(has); else if (typeof v === 'object') Object.values(v).forEach(has); };
  (P.assets || []).forEach(a => { if (a.team === id) n++; has(a.logics); has(a.comps); }); return n;
}
function openTeamsDialog(done) {
  const dlg = openDialog('Equipos', () => { closeDialog(dlg); if (done) done(); });
  const render = () => {
    P.teams = P.teams || []; dlg.body.innerHTML = '';
    dlg.body.append(el('p', { class: 'note' }, 'Los equipos base (NPC, Jugador, Enemigo y Neutral) siempre existen. Aquí creas los tuyos. Objetos de equipos distintos son rivales entre sí (balas, daño, perseguir…); el equipo Neutral no es rival de nadie.'));
    P.teams.forEach((t, i) => dlg.body.append(el('div', { class: 'trow' },
      el('input', { type: 'color', value: t.color || '#c8c8d0', oninput: (e) => { t.color = e.target.value; commitSoon(); } }),
      el('input', { type: 'text', value: t.name, oninput: (e) => { t.name = e.target.value || t.name; commitSoon(); } }),
      el('button', { class: 'danger', onclick: () => {
        const n = teamsUsing(t.id);
        if (n && !confirm('Este equipo se usa en ' + n + ' lugar(es). Si lo borras esos objetos quedarán sin equipo reconocido. ¿Borrar?')) return;
        P.teams.splice(i, 1); commit(); render();
      } }, '✕'))));
    if (!P.teams.length) dlg.body.append(el('p', { class: 'note' }, 'Aún no tienes equipos propios.'));
    dlg.body.append(el('button', { class: 'bonebtn', onclick: () => {
      const cols = ['#ffb84d', '#b48aff', '#5ccf4a', '#ff7ad9', '#4dd9e8', '#ffe066']; let n = P.teams.length + 1, id;
      do { id = 'eq' + n++; } while (P.teams.some(t => t.id === id) || TEAMS3.some(t => t[0] === id));
      P.teams.push({ id, name: 'Equipo ' + (P.teams.length + 1), color: cols[P.teams.length % cols.length] }); commit(); render();
    } }, '+ Nuevo equipo'));
  };
  render();
}
const SC = { // colores de bloques
  orange: { light: '#ffaa34', dark: '#ffcc66', slot: '#cc7700' },
  blue: { light: '#b3e6ff', dark: '#66cdff', slot: '#009be6' },
  green: { light: '#80ffbf', dark: '#65ef99', slot: '#49cf7b' },
  red: { light: '#ffa4b3', dark: '#ff546c', slot: '#e2001a' },
  blueGreen: { light: '#b1f1eb', dark: '#6fe8dd', slot: '#1fc0b5' },
  tool: { light: '#b6ccff', dark: '#749dff', slot: '#2f5fce' },
  gray: { light: '#e6e6e6', dark: '#cccccc', slot: '#858585' }
};

// ===================== componentes =====================
// [clave, título, tipo, valor por defecto, extra (unidad u opciones), avanzado(1 = se activa con el engranaje)]
// tipo: num, bool, enum, str, asset, sound, var, events, color
const YESNO = null;
const COMP_DEFS = {
  Body: { title: 'Física', cat: 'general', tip: 'El objeto cae con la gravedad y choca con el suelo y las paredes.', props: [['gScale', 'Mult. Gravedad', 'num', 1],
    ['groudFrictionRatio', 'Fricción', 'num', 0.8, null, 1], ['airFrictionRatio', 'Fricción del aire', 'num', 0.2, null, 1],
    ['knockCeilEvents', 'Al saltar y chocar con el techo', 'events', [], null, 1], ['landFloorEvents', 'Al aterrizar', 'events', [], null, 1]] },
  Bloqueador: { title: 'Bloqueador de paso', cat: 'general', tip: 'Los demás objetos no lo pueden atravesar (como una pared o una caja).', props: [['isBlock', 'Impedir el paso', 'bool', true], ['oneWay', 'Solo por arriba (plataforma)', 'bool', false]] },
  SingleSidePlatform: { title: 'Bloqueo por lados', cat: 'general', tip: 'Elige por qué lados bloquea. Solo "Arriba" = plataforma que se atraviesa desde abajo.', props: [['top', 'Arriba', 'bool', true], ['bottom', 'Abajo', 'bool', false], ['left', 'Izquierda', 'bool', false], ['right', 'Derecha', 'bool', false]] },
  RigidBody: { title: 'Física realista', cat: 'general', tip: 'Física de verdad: el objeto gira, rueda, rebota, se apila y lo puedes empujar. Se activa o desactiva en los ajustes del mapa o con el comando "Física realista".', props: [
    ['shape', 'Forma', 'enum', 'caja', [['caja', 'Caja'], ['circulo', 'Círculo (rueda)']]], ['bodyType', 'Tipo', 'enum', 'dinamico', [['dinamico', 'Dinámico (se mueve)'], ['estatico', 'Estático (fijo)']]],
    ['density', 'Densidad (peso)', 'num', 1], ['friction', 'Fricción', 'num', 0.5], ['bounce', 'Rebote', 'num', 0.1, '0 a 1'],
    ['gScale', 'Mult. Gravedad', 'num', 1, null, 1], ['fixedRot', 'No girar', 'bool', false, null, 1], ['damp', 'Resistencia del aire', 'num', 0.02, null, 1], ['solidForPlayer', 'El jugador se puede subir encima', 'bool', true, null, 1]] },
  Collider: { title: 'Detector de colisión', cat: 'general', tip: 'Detecta cuando otro objeto lo toca o deja de tocarlo. Su forma (línea naranja) puede ser distinta a la del cuerpo.', props: [['shape', 'Forma', 'colshape'], ['checkTeam', 'Detectar equipo', 'enum', '*', '@teams'],
    ['enterEvents', 'Cuando está en contacto', 'events', []], ['exitEvents', 'Cuando para el contacto', 'events', []]] },
  Tile: { title: 'Tile', cat: 'dedicated', only: ['tile'], tip: '"Impedir el paso" funciona en la capa principal y en las capas con colisión activada (Capas → ⚙ → Activar colisión). En una capa decorativa sin colisión se atraviesa.', props: [['isBlock', 'Impedir el paso', 'bool', true], ['tileShape', 'Caja de colisión', 'enum', 'completo', [['completo', 'Completa'], ['plataforma', 'Plataforma (solo arriba)'], ['pequeno', 'Pequeña']]], ['blockBullet', 'Le afectan balas', 'bool', true], ['frictionRatio', 'Fricción', 'num', 1, null, 1]] },
  Mover: { title: 'Movimiento', cat: 'dedicated', tip: 'Hace que el objeto camine, salte, patrulle o persiga.', props: [
    ['_manim', 'Animación', 'moveranim'],
    ['moveType', 'Estilo de movimiento', 'enum', 'patrulla', [['jugador', 'Controlado por el jugador'], ['patrulla', 'Patrullar'], ['perseguir', 'Perseguir al jugador'], ['volar', 'Volar'], ['quieto', 'Quieto']]],
    ['moveSpeed', 'Vel. movimiento', 'num', 3, 'casillas/seg'], ['jumpHight', 'Altura de salto', 'num', 3, 'casillas'], ['jumpStep', 'Doble salto', 'num', 1, 'saltos', 1],
    ['acc', 'Aceleración', 'num', 0, '0 = instantánea', 1], ['frictionAcc', 'Frenar', 'num', 0, '0 = instantáneo', 1], ['enabelClimbWall', 'Escalando paredes', 'bool', false, null, 1],
    ['turnAtEdge', 'Girar en los bordes', 'bool', true, null, 1], ['jumpSound', 'Sonido de salto', 'sound', 'jump1', null, 1]] },
  PickProp: { title: 'Recogible', cat: 'dedicated', tip: 'El jugador lo recoge al tocarlo y suma a una variable.', props: [['variable', 'Variable', 'var', 'puntos'], ['amount', 'Monto', 'num', 1], ['sound', 'Sonido', 'sound', 'coin1'], ['pickEvents', 'Al recoger', 'events', [], null, 1]] },
  Hper: { title: 'Vida', cat: 'battle', tip: 'El objeto tiene vida, recibe daño y muere.', props: [['hpMax', 'Max vida', 'num', 3], ['beatenLockHpTime', 'Invencibilidad', 'num', 1, 'seg'], ['beatenBackPercent', 'Knockback %', 'num', 100],
    ['showBar', 'Barra de vida', 'bool', true, null, 1], ['showToastOnbeaten', 'Mostrar el daño recibido', 'bool', false, null, 1],
    ['beatenEvents', 'Al recibir un golpe', 'events', []], ['onDeadEvents', 'Cuando mueres', 'events', []]] },
  Damager: { title: 'Daño', cat: 'battle', tip: 'Quita vida a lo que toca.', props: [['dmg', 'Daño', 'num', 1], ['beatBackRange', 'Knockback', 'num', 1], ['dmgType', 'Tipo de daño', 'enum', 'enemigos', [['enemigos', 'Solo a enemigos'], ['todos', 'A todos']]],
    ['dmgInterval', 'Intervalo de daño', 'num', 0.5, 'seg'], ['critProbability', 'Índice de golpes críticos', 'num', 0, '%', 1], ['critRate', 'Mult. golpes críticos', 'num', 2, null, 1],
    ['beatEvents', 'Cuando se golpea el objetivo', 'events', [], null, 1], ['killEvents', 'Cuando el objetivo es destruido', 'events', [], null, 1]] },
  Gun: { title: 'Arma de fuego', cat: 'battle', tip: 'Dispara balas (botón B o X).', props: [['bullet', 'Bala', 'asset', ''], ['interval', 'Cadencia', 'num', 0.3, 'seg'], ['bulletSpeed', 'Velocidad inicial', 'num', 12, 'casillas/seg'],
    ['range', 'Rango', 'num', 0, 'casillas (0 = según la bala)'], ['aimType', 'Modo de disparo', 'enum', 'frente', [['frente', 'Hacia el frente'], ['jugador', 'Apuntar al jugador'], ['cercano', 'Al enemigo más cercano']]],
    ['auto', 'Disparo automático', 'bool', false], ['scatter', 'Ángulo de dispersión', 'num', 0, 'grados', 1], ['magCapacity', 'Capacidad del cargador', 'num', 0, '0 = infinito', 1], ['reloadTime', 'Tiempo de recarga', 'num', 1, 'seg', 1],
    ['sound', 'Sonido', 'sound', 'laser1'], ['bulletFireEvents', 'Al disparar', 'events', [], null, 1], ['hitEvents', 'Cuando se golpea el objetivo', 'events', [], null, 1],
    ['killEvents', 'Cuando el objetivo es destruido', 'events', [], null, 1], ['whenBulletEmptyEvents', 'Cuando se acaban las balas', 'events', [], null, 1]] },
  Sword: { title: 'Pelea cuerpo a cuerpo', cat: 'battle', tip: 'Ataca con espada al frente (botón B o X). Los enemigos atacan solos si el jugador está cerca.', props: [['dmg', 'Daño', 'num', 1], ['range', 'Alcance', 'num', 1, 'casillas'], ['interval', 'Tiempo entre ataques', 'num', 0.4, 'seg'],
    ['beatBackRange', 'Knockback', 'num', 1, null, 1], ['auto', 'Ataca solo (enemigos)', 'bool', true, null, 1], ['critProbability', 'Índice de golpes críticos', 'num', 0, '%', 1], ['critRate', 'Mult. golpes críticos', 'num', 2, null, 1],
    ['sound', 'Sonido', 'sound', 'shift', null, 1], ['beatEvents', 'Cuando se golpea el objetivo', 'events', [], null, 1], ['killEvents', 'Cuando el objetivo es destruido', 'events', [], null, 1]] },
  Bullet: { title: 'Bala', cat: 'battle', tip: 'Vuela en línea recta y desaparece al chocar.', props: [['lifeTime', 'Tiempo de vuelo', 'num', 2, 'seg'], ['gScale', 'Mult. Gravedad', 'num', 0], ['pierce', 'Atraviesa enemigos', 'bool', false],
    ['tangentAcc', 'Aceleración', 'num', 0, null, 1], ['reflectCnt', 'Rebotes', 'num', 0, null, 1], ['throughtCnt', 'Penetración', 'num', 0, 'objetivos', 1]] },
  Bomb: { title: 'Bomba', cat: 'battle', tip: 'Explota y daña a todo lo que está cerca.', props: [['range', 'Radio de la explosión', 'num', 1.5, 'casillas'], ['dmg', 'Daño por explosión', 'num', 1], ['detonateTime', 'Detonación', 'num', 1, 'seg'],
    ['auto', 'Cuenta atrás al crearse', 'bool', true], ['touch', 'Explota al tocar un enemigo', 'bool', false, null, 1], ['beatBackRange', 'Knockback', 'num', 1, null, 1],
    ['critProbability', 'Índice de golpes críticos', 'num', 0, '%', 1], ['critRate', 'Mult. golpes críticos', 'num', 2, null, 1], ['sound', 'Sonido', 'sound', 'explosion1', null, 1],
    ['beatEvents', 'Cuando se golpea el objetivo', 'events', [], null, 1], ['killEvents', 'Cuando el objetivo es destruido', 'events', [], null, 1]] },
  RedSync: { title: 'Sincronizado en red', cat: 'general', tip: 'Multijugador: el anfitrión controla este objeto (sus scripts y movimiento) y los demás jugadores lo ven moverse igual. Si un invitado lo golpea o lo destruye, se le avisa al anfitrión.', props: [] },
  SoundSource: { title: 'Fuente de sonido', cat: 'general', tip: 'Este objeto suena (por ejemplo una cascada o una radio). Se oye más fuerte cerca del jugador y deja de oírse al alejarse.', props: [
    ['sound', 'Sonido', 'sound', 'coin1'], ['autoplay', 'Empezar al aparecer', 'bool', true], ['loop', 'Repetir sin parar', 'bool', true], ['volume', 'Volumen', 'num', 80, '%'],
    ['dist', 'Se oye hasta', 'num', 10, 'casillas (0 = en todo el mapa)']] },
  Spring: { title: 'Resorte', cat: 'device', tip: 'Hace rebotar a quien lo pisa.', props: [['jumpH', 'Rebotar', 'num', 5, 'casillas'], ['reboundEvents', 'Al rebotar', 'events', []]] },
  Portal: { title: 'Teletransportador', cat: 'device', tip: 'Lleva al jugador hasta otro objeto (por su nombre).', props: [['target', 'Destino (nombre del objeto)', 'str', ''], ['portalType', 'Activar', 'enum', 'tocar', [['tocar', 'Al tocar'], ['interactuar', 'Al pulsar interactuar (E / B)']]], ['evts', 'Después de teletransportar', 'events', [], null, 1]] },
  TrapPlatform: { title: 'Desvanecimiento', cat: 'device', needs: 'Bloqueador', tip: 'Desaparece un rato después de pisarlo.', props: [['fadeTime', 'Desaparecer en', 'num', 1, 'seg'], ['recover', 'Reaparecer en', 'num', 3, 'seg']] },
  ConveyorPlatform: { title: 'Cinta transportadora', cat: 'device', needs: 'Bloqueador', tip: 'Mueve lo que está encima.', props: [['speed', 'Velocidad horiz.', 'num', 2, 'casillas/seg']] },
  Ladder: { title: 'Escalera', cat: 'device', tip: 'El jugador puede subir y bajar con las flechas.', props: [] },
  Lurker: { title: 'Pico', cat: 'device', tip: 'Sale y se esconde solo. Daña a quien lo toca mientras está fuera.', props: [['auto', 'Estocada automática', 'bool', true], ['showTime', 'Revelar tiempo', 'num', 1, 'seg'], ['hideTime', 'Tiempo de retracción', 'num', 1, 'seg'],
    ['state', 'Estado inicial', 'enum', 'visible', [['visible', 'Fuera'], ['oculto', 'Escondido']]], ['dmg', 'Daño', 'num', 1]] },
  Switch: { title: 'Interruptor', cat: 'device', tip: 'Se enciende y apaga al tocarlo o al pulsar interactuar.', props: [['begStatus', 'Estado inicial', 'enum', 'off', [['off', 'Apagado'], ['on', 'Encendido']]], ['mode', 'Se acciona', 'enum', 'tocar', [['tocar', 'Al tocar'], ['interactuar', 'Al pulsar interactuar (E / B)']]],
    ['onEvts', 'Cuando está encendido', 'events', []], ['offEvts', 'Cuando está apagado', 'events', []]] },
  Interactive: { title: 'Interacción', cat: 'device', tip: 'Muestra un aviso cuando el jugador está cerca; al pulsar E (o B) se ejecuta el script.', props: [['interactEvts', 'Cuando se toca el botón interactuar', 'events', []]] },
  MonsterPortal: { title: 'Puerta de monstruos', cat: 'device', tip: 'Genera monstruos cada cierto tiempo.', props: [['monster', 'Monstruo', 'asset', ''], ['type', 'Generación', 'enum', 'auto', [['auto', 'Automática'], ['comando', 'Solo con el comando "Generar"']]], ['interval', 'Intervalo', 'num', 3, 'seg'],
    ['max', 'Existe en el mapa', 'num', 3], ['maxCnt', 'Cantidad total', 'num', 0, '0 = sin límite'], ['spawnEvents', 'Al generar', 'events', [], null, 1]] },
  Animator: { title: 'Animación', cat: 'display', tip: 'Animaciones 2D por cuadros: quieto, caminar, saltar, caer, atacar, herido, morir… Se cambian solas según lo que hace el personaje, o con el comando "Reproducir animación".', props: [
    ['_edit', 'Animaciones', 'anims'], ['auto', 'Cambiar de animación automáticamente', 'bool', true],
    ['animIdle', 'Quieto', 'anim', 'quieto'], ['animWalk', 'Caminar / correr', 'anim', 'caminar'], ['animJump', 'Saltar (subiendo)', 'anim', 'saltar'], ['animFall', 'Caer (bajando)', 'anim', 'caer'],
    ['animAttack', 'Atacar / disparar', 'anim', 'atacar'], ['animHurt', 'Recibir daño', 'anim', 'herido'], ['animDeath', 'Morir', 'anim', 'morir'], ['animClimb', 'Subir escalera', 'anim', 'escalar', null, 1],
    ['speed', 'Velocidad de animación', 'num', 1], ['deathHold', 'Tiempo del cuerpo tras morir', 'num', 0.6, 'seg', 1]] },
  Skeleton: { title: 'Esqueleto (huesos)', cat: 'display', tip: 'El objeto se dibuja con huesos y piezas animadas. Toca "Editar huesos y animaciones" para moverlos y crear animaciones.', props: [
    ['_edit', 'Huesos y animaciones', 'bones'], ['auto', 'Elegir animación automáticamente', 'bool', true], ['animIdle', 'Animación quieto', 'anim', 'quieto'], ['animWalk', 'Animación caminar', 'anim', 'caminar'],
    ['animJump', 'Animación saltar', 'anim', 'saltar'], ['animAttack', 'Animación atacar', 'anim', 'atacar'], ['speed', 'Velocidad de animación', 'num', 1],
    ['ragdoll', 'Ragdoll al morir (cae con física)', 'bool', true], ['ragdollTime', 'Duración del ragdoll', 'num', 5, 'seg (0 = siempre)', 1], ['hideSprite', 'Ocultar la imagen normal', 'bool', true, null, 1]] },
  ParticleEffect: { title: 'Partículas', cat: 'display', tip: 'Suelta partículas: fuego, humo, chispas, polvo, magia…', props: [
    ['playType', 'Emitir', 'enum', 'siempre', [['siempre', 'Siempre'], ['comando', 'Solo con "Empezar a emitir"']]], ['launchNumPerSec', 'Cantidad/seg', 'num', 30], ['launchAngle', 'Ángulo de emisión', 'num', 90, 'grados (90 = arriba)'], ['spread', 'Apertura', 'num', 40, 'grados'],
    ['startSpeed', 'Velocidad inicial', 'num', 2.5, 'casillas/seg'], ['duration', 'Tiempo de vida', 'num', 1, 'seg'], ['colorFrom', 'Color inicial', 'color', '#ffd43b'], ['colorTo', 'Color final', 'color', '#ff4d6d'],
    ['scaleOnBegin', 'Tamaño inicial', 'num', 6, 'px'], ['scaleOnEnd', 'Tamaño final', 'num', 1, 'px'], ['transparentOnBegin', 'Opacidad inicial', 'num', 100, '%', 1], ['transparentOnEnd', 'Opacidad final', 'num', 0, '%', 1],
    ['gravityDir', 'Gravedad', 'num', 0, 'casillas/seg² (+ = abajo)', 1], ['mapping', 'Forma', 'enum', 'circulo', [['circulo', 'Círculo'], ['cuadrado', 'Cuadrado'], ['estrella', 'Estrella'], ['suave', 'Suave (luz / humo)'], ['chispa', 'Chispa (línea)'], ['anillo', 'Anillo (burbuja)'], ['imagen', 'Imagen de un recurso']], 1], ['additive', 'Brillo (aditivo)', 'bool', true, null, 1],
    ['image', 'Recurso para la forma «Imagen»', 'asset', '', null, 1], ['shape', 'Zona de salida', 'enum', 'caja', [['punto', 'Un punto (el centro)'], ['caja', 'El cuerpo del objeto'], ['circulo', 'Un círculo'], ['linea', 'Una línea horizontal']], 1], ['shapeSize', 'Tamaño de la zona', 'num', 0, 'px (radio / mitad del ancho)', 1],
    ['speedVar', 'Variación de velocidad', 'num', 30, '%', 1], ['lifeVar', 'Variación de vida', 'num', 30, '%', 1], ['sizeVar', 'Variación de tamaño', 'num', 0, '%', 1], ['windX', 'Viento', 'num', 0, 'casillas/seg² (+ = derecha)', 1], ['drag', 'Frenado', 'num', 0, '0 = nada, 2 = mucho', 1],
    ['rotSpeed', 'Giro', 'num', 0, 'grados/seg', 1], ['rainbow', 'Colores al azar', 'bool', false, null, 1], ['space', 'Seguir al objeto', 'enum', 'mundo', [['mundo', 'No (se quedan donde nacen)'], ['local', 'Sí (se mueven con el objeto)']], 1], ['burstOnStart', 'Ráfaga al empezar', 'num', 0, 'partículas', 1]] },
  MotionStreak: { title: 'Sendero', cat: 'display', tip: 'Deja una estela detrás del objeto al moverse.', props: [['color', 'Color', 'color', '#ffffff'], ['fadeTime', 'Tiempo', 'num', 0.3, 'seg'], ['width', 'Ancho', 'num', 10, 'px']] },
  Tiled: { title: 'Duplicar', cat: 'display', tip: 'Repite la imagen del objeto en filas y columnas.', props: [['col', 'Horizontal', 'num', 2], ['row', 'Vertical', 'num', 1]] },
  LevelComp: { title: 'Nivel', cat: 'battle', tip: 'Nivel y experiencia. Cuando la Exp llega al límite, sube de nivel.', props: [['lvl', 'Nv. inicial', 'num', 1], ['exp', 'Exp actual', 'num', 0], ['expLimit', 'Exp necesario', 'num', 5], ['expGrow', 'Exp extra por nivel', 'num', 5, null, 1], ['levelUpEvents', 'Cuando el nivel cambia', 'events', []]] },
  ItemUseProp: { title: 'Item', cat: 'dedicated', tip: 'Objeto que se puede usar (poción, llave…). Con "Recogible" se guarda al tocarlo.', props: [['useWhenPick', 'Auto-usar al recolectar', 'bool', false], ['disposable', 'Utilizable una vez', 'bool', true], ['useEvents', 'Cuando se usa', 'events', []]] },
  GameLabel: { title: 'Texto', cat: 'display', tip: 'Escribe un texto sobre el objeto. Usa {variable} para mostrar variables.', props: [['text', 'Texto', 'str', 'Texto'], ['size', 'Tamaño', 'num', 22], ['color', 'Color', 'color', '#ffffff']] },
  Billboard: { title: 'Tablón de anuncios', cat: 'display', tip: 'Muestra un mensaje en un globo cuando el jugador se acerca.', props: [['text', 'Texto', 'str', '¡Hola, viajero!'], ['type', 'Tipo', 'enum', 'cerca', [['cerca', 'Al acercarse el jugador'], ['siempre', 'Siempre']]]] },
  OutLine: { title: 'Contorno', cat: 'display', tip: 'Dibuja un borde de color alrededor del objeto.', props: [['size', 'Tamaño', 'num', 2], ['color', 'Color', 'color', '#ffffff']] },
  UVAnimation: { title: 'Control de diapositivas', cat: 'display', tip: 'La imagen se desplaza dentro del objeto (agua, cascadas, cintas…).', props: [['xSpeed', 'Velocidad horiz.', 'num', 1, 'vueltas/seg'], ['ySpeed', 'Velocidad vert.', 'num', 0, 'vueltas/seg']] },
  // ---- Interfaz personalizada (UI) ----
  GameButton: { title: 'Botón', cat: 'ui', props: [['text', 'Texto', 'str', 'Botón'], ['size', 'Tamaño de texto', 'num', 20], ['color', 'Color', 'color', '#1aa7ff'], ['textColor', 'Color de texto', 'color', '#000000'],
    ['radius', 'Redondeo', 'num', 14], ['key', 'Funciona como tecla', 'enum', '', [['', 'Ninguna'], ['Space', 'Saltar (A)'], ['KeyX', 'Atacar / disparar (B)'], ['ArrowLeft', 'Izquierda'], ['ArrowRight', 'Derecha'], ['ArrowUp', 'Arriba'], ['ArrowDown', 'Abajo']]], ['sound', 'Sonido', 'sound', 'clickBtn'], ['clickEvents', 'Al hacer clic', 'events', []]] },
  GameProgress: { title: 'Barra de progreso', cat: 'ui', props: [['value', 'Valor', 'num', 70], ['max', 'Máximo', 'num', 100], ['variable', 'Mostrar variable', 'var', ''], ['color', 'Color', 'color', '#5ccf4a'], ['bg', 'Fondo', 'color', '#333333'], ['showText', 'Mostrar número', 'bool', false]] },
  GameSlider: { title: 'Deslizador', cat: 'ui', props: [['value', 'Valor', 'num', 50], ['min', 'Mínimo', 'num', 0], ['max', 'Máximo', 'num', 100], ['variable', 'Guardar en variable', 'var', ''], ['color', 'Color', 'color', '#1aa7ff'], ['changeEvents', 'Al cambiar', 'events', []]] },
  GameToggle: { title: 'Interruptor', cat: 'ui', props: [['on', 'Encendido', 'bool', false], ['variable', 'Guardar en variable', 'var', ''], ['color', 'Color', 'color', '#5ccf4a'], ['changeEvents', 'Al cambiar', 'events', []]] },
  GameEditBox: { title: 'Caja de texto', cat: 'ui', props: [['text', 'Texto', 'str', ''], ['placeholder', 'Texto de ayuda', 'str', 'Escribe aquí…'], ['size', 'Tamaño de texto', 'num', 18], ['variable', 'Guardar en variable', 'var', ''], ['submitEvents', 'Al terminar de escribir', 'events', []]] },
  GameTouchPad: { title: 'Joystick', cat: 'ui', props: [] },
  GamePanel: { title: 'Panel', cat: 'ui', props: [['color', 'Color', 'color', '#262626'], ['radius', 'Redondeo', 'num', 18], ['border', 'Borde negro', 'bool', true]] }
};
const COMP_CATS = [['ui', 'UI', 'image'], ['general', 'General', 'gear'], ['dedicated', 'Dedicado', 'star'], ['battle', 'Batalla', 'flip'], ['device', 'Dispositivo', 'box'], ['display', 'Visualización', 'eye']];
const COMP_FUNCS = {
  GameObject: [['destroy', 'Autodestruirse', []], ['playSoundHere', 'Reproducir sonido desde este objeto (se oye según la distancia)', [['sound', 'Sonido', 'coin1'], ['num', 'Se oye hasta (casillas)', 10], ['num', 'Volumen %', 80]]], ['soundSource', 'Fuente de sonido: sonar / parar', [['bool', 'Sonando', true]]], ['playAnim', 'Reproducir animación', [['animname', 'Animación', 'caminar'], ['playmode', 'Modo', 'loop']]], ['stopAnim', 'Detener animación', []], ['autoAnim', 'Animación automática (según el movimiento)', []], ['broadcast', 'Transmitir', [['str', 'Mensaje', 'hola'], ['any', 'Valor (opcional)', 0]]], ['canSee', '¿Puede ver a? (nada sólido en medio)', [['obj', 'Objetivo']]], ['particles', 'Soltar partículas (efecto)', [['particlepreset', 'Efecto', 'explosion'], ['num', 'Cantidad', 30]]], ['moveTo', 'Ir a la posición', [['num', 'X', 0], ['num', 'Y', 0]]],
    ['moveByAngle', 'Se mueve a lo largo del ángulo', [['num', 'Ángulo', 0], ['num', 'Distancia', 1]]], ['faceTo', 'Mirar hacia', [['obj', 'Objetivo']]], ['faceByAngle', 'Caras a lo largo del ángulo', [['num', 'Ángulo', 0]]], ['flip', 'Voltear', []],
    ['spawn', 'Generar recurso', [['asset', 'Recurso']]], ['say', 'Decir', [['str', 'Texto', '¡Hola!'], ['num', 'Segundos', 2]]], ['setActive', 'Activar / desactivar', [['bool', 'Activo', true]]],
    ['setCollide', 'Activar / desactivar colisión física', [['bool', 'Colisiona', true]]], ['setContacts', 'Activar / desactivar detección de contactos', [['bool', 'Detecta', true]]],
    ['setScript', 'Activar / desactivar un script', [['scriptname', 'Script', 'Script 1'], ['bool', 'Activo', true]]], ['setComp', 'Activar / desactivar un componente', [['comp', 'Componente', 'Hper'], ['bool', 'Activo', true]]],
    ['fx', 'Efecto', [['fxkind', 'Efecto', 'bounce'], ['num', 'Segundos', 0.5], ['num', 'Fuerza / veces', 1], ['bool', 'Repetir sin parar', false]]], ['stopFx', 'Detener efectos', []], ['slideTo', 'Deslizarse a', [['num', 'X', 5], ['num', 'Y', 3], ['num', 'Segundos', 1], ['ease', 'Curva', 'quadInOut']]],
    ['fadeTo', 'Cambiar opacidad a', [['num', 'Opacidad %', 0], ['num', 'Segundos', 1]]], ['scaleTo', 'Cambiar escala a', [['num', 'Escala', 2], ['num', 'Segundos', 0.5], ['ease', 'Curva', 'backOut']]],
    ['rotateTo', 'Girar hasta', [['num', 'Ángulo', 90], ['num', 'Segundos', 0.5], ['ease', 'Curva', 'smooth']]], ['colorTo', 'Cambiar color a', [['color', 'Color', '#ff4444'], ['num', 'Segundos', 1]]],
    ['genChild', 'Generar herencia (hijo)', [['asset', 'Recurso'], ['num', 'Desplazamiento X', 0], ['num', 'Desplazamiento Y', -1]]], ['setChild', 'Fijar como herencia', [['obj', 'Objeto']]],
    ['dropChild', 'Soltar hijo', [['obj', 'Objeto']]], ['clearChild', 'Destruir todos los hijos', []], ['getChild', 'Num herencia', []], ['findChildByName', 'Buscar hijo por nombre', [['str', 'Nombre', '']]],
    ['angleTo', 'Ángulo hacia', [['obj', 'Objetivo']]], ['distanceTo', 'Distancia hasta', [['obj', 'Objetivo']]], ['closest', 'El más cercano del equipo', [['team', 'Equipo', 'enemigo']]]],
  Mover: [['beginMove', 'Empieza a moverte', []], ['endMove', 'Dejar de moverte', []], ['jump', 'Saltar', []], ['beginFollow', 'Empezar a perseguir', [['obj', 'Objetivo']]], ['endFollow', 'Dejar de perseguir', []], ['moveTime', 'Mover por x segundos', [['num', 'Tiempo (seg)', 1]]], ['aiMoveTo', 'Auto nav a la ubicación', [['num', 'X', 5], ['num', 'Y', 3]]]],
  Hper: [['die', 'Muerte instantánea', []], ['addHp', 'Recuperar la vida', [['num', 'Recuperación', 1]]], ['subHp', 'Pérdida de vida', [['num', 'Cantidad perdida', 1]]], ['lockHp', 'Invencible', [['num', 'Tiempo (seg)', 2]]]],
  Gun: [['fire', 'Ataca una vez', []], ['beginFire', 'Empezar a atacar', []], ['endFire', 'Dejar de atacar', []], ['setAngle', 'Ángulo de tiro', [['num', 'Ángulo', 0]]], ['beginAim', 'Empezar a apuntar', [['obj', 'Objetivo']]], ['endAim', 'Dejar de apuntar', []], ['reload', 'Recargar', []]],
  Bullet: [['disappear', 'Desaparecer', []]],
  TrapPlatform: [['beginWarning', 'Empezar a soltar', []]],
  ConveyorPlatform: [['beginRunning', 'Empezar', []], ['stopRunning', 'Detener', []]],
  Billboard: [['show', 'Mostrar texto', []], ['hide', 'Ocultar texto', []]],
  Sword: [['attack', 'Atacar', []]],
  Bomb: [['detonate', 'Iniciar detonación', []], ['stop', 'Detener la detonación', []], ['explode', 'Explosión instantánea', []]],
  Switch: [['turnOn', 'Encender', []], ['turnOff', 'Apagar', []], ['toggle', 'Cambiar', []]],
  Lurker: [['show', 'Sacar el pico', []], ['hide', 'Esconder el pico', []]],
  MonsterPortal: [['spawn', 'Gen. 1 monstruo', []], ['spawnGroup', 'Generar grupo de monstruos', [['num', 'Cantidad', 3]]]],
  RigidBody: [['impulse', 'Empujar', [['num', 'Fuerza X', 5], ['num', 'Fuerza Y (arriba)', 5]]], ['spin', 'Girar', [['num', 'Grados/seg', 360]]]],
  ParticleEffect: [['startLaunch', 'Empezar a emitir', []], ['stopLaunch', 'Dejar de emitir', []], ['burst', 'Explosión de partículas', [['num', 'Cantidad', 30]]]],
  LevelComp: [['levelUp', 'Subir de nivel', []], ['addExp', 'Aumentar Exp', [['num', 'Exp', 1]]]],
  ItemUseProp: [['use', 'Usar', []]],
  Animator: [['play', 'Reproducir animación', [['animname', 'Animación', 'atacar'], ['playmode', 'Modo', 'back']]], ['stop', 'Detener animación', []], ['resume', 'Continuar animación', []], ['auto', 'Volver a la animación automática', []]],
  Skeleton: [['play', 'Reproducir animación', [['str', 'Animación', 'caminar']]], ['auto', 'Animación automática', []], ['ragdoll', 'Convertir en ragdoll', []]],
  System: [['netSend', 'Red: enviar mensaje a los otros jugadores', [['str', 'Mensaje', 'hola'], ['any', 'Valor (opcional)', 0]]], ['netLobby', 'Red: abrir la sala (crear / unirse)', []], ['netLeave', 'Red: salir de la partida', []], ['shader', 'Shader: encender / apagar', [['shadername', 'Shader', ''], ['bool', 'Encendido', true]]], ['music', 'Música', [['music', 'Música', ''], ['musicact', 'Hacer', 'sonar']]], ['musicVolume', 'Volumen de la música', [['music', 'Música', ''], ['num', 'Volumen %', 50]]], ['win', 'Victoria', [['str', 'Texto', '¡Ganaste!']]], ['lose', 'Juego terminado', [['str', 'Texto', 'Juego terminado']]], ['restart', 'Reiniciar', []], ['scene', 'Cambiar de mapa', [['scene', 'Escena']]],
    ['sound', 'Reproducir SFX', [['sound', 'Sonido', 'coin1']]], ['toast', 'Mostrar mensaje', [['str', 'Texto', '¡Hola!']]], ['broadcast', 'Transmitir a todos', [['str', 'Mensaje', 'hola'], ['any', 'Valor (opcional)', 0]]],
    ['save', 'Guardar dato (queda aunque cierres el juego)', [['str', 'Nombre', 'record'], ['any', 'Valor', 0]]], ['load', 'Dato guardado', [['str', 'Nombre', 'record'], ['any', 'Si no existe', 0]]],
    ['hasSave', '¿Existe el dato guardado?', [['str', 'Nombre', 'record']]], ['deleteSave', 'Borrar dato guardado (* = todos)', [['str', 'Nombre', 'record']]],
    ['objAt', 'Objeto en la posición', [['num', 'X', 0], ['num', 'Y', 0]]], ['openURL', 'Abrir página web', [['str', 'Dirección', 'https://']]],
    ['setFPS', 'Límite de FPS (0 = sin límite)', [['num', 'FPS', 60]]], ['resolution', 'Resolución del juego', [['num', 'Ancho (px)', 1280], ['num', 'Alto (px)', 720]]], ['fullscreen', 'Pantalla completa', [['bool', 'Activada', true]]],
    ['timeScale', 'Velocidad del juego (1 normal, 0.5 cámara lenta)', [['num', 'Velocidad', 0.5]]], ['pause', 'Pausar el juego (los scripts siguen)', [['bool', 'Pausado', true]]],
    ['showFPS', 'Mostrar FPS en pantalla', [['bool', 'Mostrar', true]]], ['smoothing', 'Suavizar imágenes (no = pixel art nítido)', [['bool', 'Suavizar', true]]], ['cursor', 'Mostrar el cursor del ratón', [['bool', 'Mostrar', true]]],
    ['spawnAt', 'Generar recurso en', [['asset', 'Recurso'], ['num', 'X', 0], ['num', 'Y', 0]]], ['vibrate', 'Vibrar', [['num', 'Segundos', 0.2]]],
    ['openUI', 'Abrir interfaz', [['ui', 'Interfaz']]], ['closeUI', 'Cerrar interfaz', [['ui', 'Interfaz']]], ['physics', 'Física realista (activar / desactivar)', [['bool', 'Activada', true]]],
    ['zoom', 'Zoom de la cámara', [['num', 'Zoom (1 = normal, 2 = el doble de cerca)', 2], ['num', 'Segundos', 0.5], ['ease', 'Curva', 'smooth']]], ['camFollow', 'La cámara sigue a', [['obj', 'Objeto']]],
    ['camLookAt', 'La cámara mira a la posición', [['num', 'X', 10], ['num', 'Y', 5]]], ['camFree', 'La cámara vuelve al jugador', []], ['camSmooth', 'Suavidad de la cámara', [['num', '0.01 lenta … 1 instantánea', 0.15]]],
    ['shake', 'Temblor de cámara', [['num', 'Segundos', 0.4], ['num', 'Fuerza', 6]]], ['particles', 'Crear partículas en un lugar', [['particlepreset', 'Efecto', 'explosion'], ['num', 'X (casillas)', 0], ['num', 'Y (casillas)', 0], ['num', 'Cantidad', 30]]], ['count', 'Cantidad de objetos con nombre / equipo', [['str', 'Nombre o equipo', '']]], ['log', 'Mostrar en consola', [['any', 'Valor', 'hola']]]]
};
const FUNC_RET = { 'GameObject.canSee': 'bool', 'System.load': 'any', 'System.hasSave': 'bool', 'System.objAt': 'obj', 'GameObject.genChild': 'obj', 'GameObject.getChild': 'num', 'GameObject.findChildByName': 'obj', 'MonsterPortal.spawnGroup': 'num', 'GameObject.spawn': 'obj', 'System.spawnAt': 'obj', 'MonsterPortal.spawn': 'obj', 'GameObject.closest': 'obj', 'GameObject.angleTo': 'num', 'GameObject.distanceTo': 'num', 'System.count': 'num' };
const GO_PROP_DEFS = [['name', 'Nombre', 'str'], ['team', 'Equipo', 'str'], ['x', 'Posición X', 'num'], ['y', 'Posición Y', 'num'], ['angle', 'Ángulo', 'num'], ['opacity', 'Opacidad', 'num'], ['active', 'Activo', 'bool'], ['collide', 'Colisión física', 'bool'], ['contacts', 'Detectar contactos', 'bool'],
  ['width', 'Ancho', 'num'], ['height', 'Alto', 'num'], ['vx', 'Velocidad X', 'num'], ['vy', 'Velocidad Y', 'num'], ['face', 'Dirección (1 / -1)', 'num'], ['color', 'Color', 'color'], ['scale', 'Escala', 'num'], ['cx', 'Centro X', 'num'], ['cy', 'Centro Y', 'num'], ['grounded', 'Está en el suelo', 'bool']];
const SYS_PROPS = [['netOn', 'Red: ¿conectado?', 'bool'], ['netHost', 'Red: ¿soy el anfitrión?', 'bool'], ['netId', 'Red: mi número de jugador', 'num'], ['netPlayers', 'Red: cantidad de jugadores', 'num'], ['netPort', 'Red: puerto de la partida', 'num'], ['time', 'Tiempo de juego', 'num'], ['scene', 'Mapa actual', 'str'], ['objCount', 'Cantidad de objetos', 'num'], ['camZoom', 'Zoom de la cámara', 'num'], ['camX', 'Cámara X', 'num'], ['camY', 'Cámara Y', 'num'],
  ['mouseX', 'Ratón / dedo X', 'num'], ['mouseY', 'Ratón / dedo Y', 'num'], ['mouseDown', 'Ratón / dedo presionado', 'bool'], ['screenW', 'Ancho de la pantalla (casillas)', 'num'], ['screenH', 'Alto de la pantalla (casillas)', 'num'],
  ['year', 'Fecha: año', 'num'], ['month', 'Fecha: mes', 'num'], ['day', 'Fecha: día', 'num'], ['weekday', 'Fecha: día de la semana (1 lunes … 7 domingo)', 'num'], ['hour', 'Hora', 'num'], ['minute', 'Minuto', 'num'], ['second', 'Segundo', 'num'], ['clock', 'Reloj (segundos desde 1970)', 'num'],
  ['fps', 'FPS actuales', 'num'], ['resW', 'Resolución: ancho (px)', 'num'], ['resH', 'Resolución: alto (px)', 'num'], ['timeScale', 'Velocidad del juego', 'num'], ['paused', 'Juego en pausa', 'bool'], ['fullscreen', 'En pantalla completa', 'bool']];

const TRIGGERS = [
  { title: 'Ciclo de vida del objeto' },
  { trig: 'start', title: 'Cuando se crea el objeto' },
  { trig: 'destroy', title: 'Cuando es destruido' },
  { trig: 'broadcast', title: 'Al recibir la transmisión', arg: 'msg', params: ['Mensaje', 'Emisor', 'Valor'] },
  { trig: 'every', title: 'Ejecutar una vez cada "x" seg', arg: 'sec' },
  { title: 'Colisión' },
  { trig: 'touch', title: 'En contacto con otro objeto', arg: 'filter', params: ['Colisionador'] },
  { trig: 'untouch', title: 'Al salir de contacto con otro objeto', params: ['Colisionador'] },
  { title: 'Funciones' },
  { trig: 'func', title: 'Función (se ejecuta con "Llamar función" o se usa su resultado)', arg: 'fname', params: ['Quién llama', 'Valor', 'Valor 2', 'Valor 3'] },
  { title: 'Teclado' },
  { trig: 'keydown', title: 'Al presionar una tecla', arg: 'key' },
  { trig: 'keyhold', title: 'Mientras se mantiene una tecla (se repite)', arg: 'key' },
  { trig: 'keynothold', title: 'Mientras NO se mantiene una tecla (se repite)', arg: 'key' },
  { trig: 'keyup', title: 'Al soltar una tecla', arg: 'key' },
  { title: 'Interfaz (UI)' },
  { trig: 'tap', title: 'Al tocar' },
  { title: 'Monitor' },
  { trig: 'propChange', title: 'Cuando el atributo cambia', arg: 'prop', params: ['Valor'] }
];
const trigDef = (t) => TRIGGERS.find(x => x.trig === t) || TRIGGERS[1];
function trigTitle(lg) {
  const d = trigDef(lg.trig);
  if (lg.trig === 'every') return 'Ejecutar una vez cada "' + (lg.sec || 1) + '" seg';
  if (lg.trig === 'touch' && lg.filter && lg.filter !== '*') return d.title + ' (' + teamInfo(lg.filter)[1] + ')';
  if (lg.trig === 'broadcast' && lg.msg) return d.title + ': "' + lg.msg + '"';
  if (lg.trig === 'propChange' && lg.prop) return d.title + ': ' + propLabel(lg.prop);
  if (lg.trig === 'func') return 'Función: ' + (lg.fname || 'sin nombre');
  if (lg.trig === 'keydown') return 'Al presionar la tecla ' + keyName(lg.key);
  if (lg.trig === 'keyhold') return 'Mientras se mantiene la tecla ' + keyName(lg.key);
  if (lg.trig === 'keynothold') return 'Mientras NO se mantiene la tecla ' + keyName(lg.key);
  if (lg.trig === 'keyup') return 'Al soltar la tecla ' + keyName(lg.key);
  return d.title;
}

// ===================== utilidades =====================
function compDefaults(type) { const d = COMP_DEFS[type]; const o = { type }; (d ? d.props : []).forEach(p => { if (p[3] !== undefined) o[p[0]] = clone(p[3]); }); return o; }
function getComp(a, type) { return (a.comps || []).find(c => c.type === type); }
function propLabel(path) {
  const [c, p] = String(path).split('.');
  if (c === 'GameObject') { const d = GO_PROP_DEFS.find(x => x[0] === p); return d ? d[1] : p; }
  if (c === 'Var') return '📦 ' + p;
  const d = COMP_DEFS[c]; const pp = d && d.props.find(x => x[0] === p); return pp ? pp[1] : (c === 'Hper' && p === 'hp' ? 'Vida actual' : p);
}
function propType(path) {
  const [c, p] = String(path).split('.');
  if (c === 'GameObject') { const d = GO_PROP_DEFS.find(x => x[0] === p); return d ? d[2] : 'any'; }
  if (c === 'Hper' && p === 'hp') return 'num';
  if (c === 'Var') return 'any';
  if (c === 'LevelComp') return 'num';
  const d = COMP_DEFS[c]; const pp = d && d.props.find(x => x[0] === p); return pp ? (pp[2] === 'enum' ? 'str' : pp[2]) : 'any';
}
function funcDef(path) { const [c, f] = String(path).split('.'); const d = (COMP_FUNCS[c] || []).find(x => x[0] === f); return d ? { comp: c, name: f, title: d[1], params: d[2] } : null; }

// convierte un recurso sin componentes (bibliotecas y juegos viejos) al sistema de componentes
const L = (trig, body, extra) => Object.assign({ id: uid(), trig, body: body || [] }, extra || {});
const X = { self: () => ({ e: 'self' }), param: (n) => ({ e: 'param', name: n }), num: (v) => ({ e: 'num', v }), str: (v) => ({ e: 'str', v }) };
function upgradeAsset(a) {
  if (a.comps) return a;
  const cat = a.cat, comps = [], logics = [];
  const add = (t, o) => comps.push(Object.assign(compDefaults(t), o || {}));
  const nm = a.name || '';
  if (!/^(def_|jl_)/.test(a.id)) {
    // recurso creado por el usuario: se conserva su lógica anterior y se le añaden componentes equivalentes
    if (cat === 'tile') add('Tile', { isBlock: a.solid !== false, tileShape: a.hitbox || 'completo' });
    else if (a.physics === 'dinamico') add('Body', { gScale: a.gravityScale == null ? 1 : a.gravityScale });
    else if (a.physics === 'estatico' && a.solid) add('Bloqueador');
    if (a.cat === 'weapon' && !(a.scripts || []).length) { add('Bullet'); add('Damager', { dmgInterval: 0 }); }
    a.comps = comps; a.logics = a.logics || [];
    return a;
  }
  if (cat === 'tile') add('Tile', { isBlock: a.solid !== false, tileShape: a.hitbox || 'completo' });
  else if (cat === 'actor') {
    if (a.id === 'def_heroe' || a.cameraFollow) { a.team = 'jugador'; add('Body'); add('Mover', { moveType: 'jugador', moveSpeed: 7, jumpHight: 3.6, jumpStep: 2 }); add('Hper', { hpMax: 3, showBar: false }); add('Gun', { bullet: 'Bola de fuego' }); }
    else if (a.team === 'npc' || a.id === 'def_aldeano') { a.team = 'npc'; add('Body'); add('Mover', { moveType: 'quieto' });
      logics.push(L('touch', [{ t: 'call', target: X.self(), fn: 'GameObject.say', args: [X.str('¡Cuidado con los slimes!'), X.num(2.5)] }], { filter: 'jugador' })); }
    else if (a.id === 'def_murcielago') { a.team = 'enemigo'; add('Mover', { moveType: 'volar', moveSpeed: 2 }); add('Hper', { hpMax: 1 }); add('Damager'); }
    else { a.team = 'enemigo'; add('Body'); add('Mover', { moveType: 'patrulla', moveSpeed: 2 }); add('Hper', { hpMax: 1 }); add('Damager'); }
  } else if (cat === 'prop') {
    if (/caja|barril/i.test(nm)) add('Bloqueador');
    else if (/cofre/i.test(nm)) add('PickProp', { variable: 'puntos', amount: 10, sound: 'gainDiamond1' });
    else if (/resorte/i.test(nm)) add('Spring', { jumpH: 6 });
    else if (/bandera/i.test(nm)) logics.push(L('touch', [{ t: 'call', target: { e: 'sys' }, fn: 'System.win', args: [X.str('¡Ganaste! Puntos: {puntos}')] }], { filter: 'jugador' }));
  } else if (cat === 'item') {
    if (/gema/i.test(nm)) add('PickProp', { variable: 'puntos', amount: 5, sound: 'gainDiamond1' });
    else if (/coraz/i.test(nm)) logics.push(L('touch', [{ t: 'call', target: X.param('Colisionador'), fn: 'Hper.addHp', args: [X.num(1)] }, { t: 'call', target: { e: 'sys' }, fn: 'System.sound', args: [X.str('gainEnergy')] }, { t: 'call', target: X.self(), fn: 'GameObject.destroy', args: [] }], { filter: 'jugador' }));
    else if (/llave/i.test(nm)) add('PickProp', { variable: 'llaves', amount: 1, sound: 'gainKey' });
    else add('PickProp', { variable: 'puntos', amount: 1, sound: 'coin1' });
  } else if (cat === 'weapon') { add('Bullet', { lifeTime: 2 }); add('Damager', { dmg: 1, dmgInterval: 0 }); a.template = true; }
  a.comps = comps; a.logics = logics;
  a.scripts = [];
  if (a.team === 'neutral' && cat === 'actor') a.team = 'npc';
  return a;
}

// ===================== animaciones y sonidos de botones =====================
let uiAudio = {};
function uiSound(name) {
  if (typeof FORJA_SOUNDS === 'undefined' || !FORJA_SOUNDS[name]) return;
  try { let a = uiAudio[name]; if (!a) a = uiAudio[name] = new Audio(FORJA_SOUNDS[name]); a.currentTime = 0; a.volume = 0.6; const p = a.play(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
}
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button, .acard, .gcard, .mi, .tcell, .bcell, .lgrow, .wcell, .createcell, .ecell');
  if (!b) return;
  b.classList.add('press');
  const up = () => { b.classList.remove('press'); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  uiSound(b.classList.contains('x') || b.dataset.close ? 'closeBtn' : 'clickBtn');
  try { if (navigator.vibrate && /Android/i.test(navigator.userAgent)) navigator.vibrate(8); } catch (err) { }
}, true);
function animIn(node, kind) { node.classList.remove('anim-out-pop', 'anim-out-up'); void node.offsetWidth; node.classList.add(kind === 'pop' ? 'anim-pop' : 'anim-up'); setTimeout(() => node.classList.remove('anim-pop', 'anim-up'), 260); }
function animOut(node, kind, done) { node.classList.add(kind === 'pop' ? 'anim-out-pop' : 'anim-out-up'); setTimeout(() => { node.classList.remove('anim-out-pop', 'anim-out-up'); done && done(); }, kind === 'pop' ? 150 : 200); }

// ===================== ficha del objeto (Inspector) =====================
const openComps = new Set(['basic']);
function renderInspector() {
  const a = A(inspId), body = $('#inspBody'); body.innerHTML = '';
  if (!a) return;
  upgradeAsset(a);
  const cv = el('canvas', { width: 64, height: 64 }); paintThumb(cv, a);
  // cabecera de Inspector4: vista previa 160x160 con botón azul de editar, y menú (engranaje) en la barra
  body.append(el('div', { class: 'ihead' },
    el('div', { class: 'ithumb' }, cv, el('button', { class: 'pen', title: 'Dibujar / editar imagen', onclick: () => openPainter(a.id) }, jic('edit', '#000'))),
    el('div', { class: 'ititle' }, el('div', { class: 't1' }, a.name), el('div', { class: 't2' }, (CATS.find(c => c[0] === a.cat) || [0, ''])[1]))));
  const mn = $('#inspMenu'); if (mn) mn.onclick = (e) => showMenu(e.currentTarget, [
    ['Cerrar', closeDrawers, false, null, 'close'],
    ['Usar como pincel', () => { closeDrawers(); setBrush(a.id); }, false, null, 'brush'],
    ['Duplicar', () => duplicateAsset(a.id), false, null, 'copy'],
    ['Borrar recurso', () => deleteAsset(a.id), true, null, 'trash']]);
  // ---- Atributos básicos ----
  const basicRows = basicDefs(a).filter(p => propVisible(a, a.basicVis, p)).map(p => basicRow(a, p));
  body.append(...compSec('basic', 'Atributos básicos', null, basicRows, a));
  // ---- componentes ----
  for (const c of a.comps) {
    const d = COMP_DEFS[c.type]; if (!d) continue;
    const rows = d.props.filter(p => propVisible(c, c._vis, p)).map(p => compPropRow(a, c, p));
    if (c.type === 'ParticleEffect') rows.unshift(particleHeader(a, c));
    if (!rows.length) rows.push(el('p', { class: 'note' }, d.props.length ? 'Toca el engranaje para mostrar más opciones.' : 'Este componente no tiene ajustes.'));
    body.append(...compSec('c_' + c.type, d.title, c, rows, a));
  }
  // ---- disparadores (lógica) ----
  const lrows = (a.logics || []).map((lg, i) => el('div', { class: 'lgrow' + (lg.off ? ' off' : ''), onclick: () => openScript(a.id, { kind: 'logic', id: lg.id }) },
    el('span', { class: 'lgdot' }), el('span', { class: 'lgt' }, el('b', {}, lg.name || ('Script ' + (i + 1))), el('small', {}, trigTitle(lg))), el('span', { class: 'lgn' }, countStmts(lg.body) + ' bloques'),
    el('button', { class: 'lgon', title: lg.off ? 'Desactivado al empezar (se puede activar con el comando \"Activar / desactivar un script\")' : 'Activo al empezar', onclick: (e) => { e.stopPropagation(); lg.off = !lg.off; commit(); renderInspector(); } }, lg.off ? 'OFF' : 'ON'),
    el('button', { class: 'lgmore', onclick: (e) => { e.stopPropagation(); showMenu(e.currentTarget, [
      ['Editar script', () => openScript(a.id, { kind: 'logic', id: lg.id }), false, null, 'pencil'],
      ['Cambiar nombre', () => askText('Nombre del script', lg.name || ('Script ' + (i + 1)), (v) => { lg.name = v.slice(0, 40); commit(); renderInspector(); }), false, null, 'pencil'],
      ['Duplicar', () => { const d = clone(lg); d.id = uid(); d.name = nextScriptName(a); a.logics.splice(i + 1, 0, d); commit(); renderInspector(); }, false, null, 'copy'],
      ['Borrar', () => { a.logics.splice(i, 1); commit(); renderInspector(); }, true, null, 'trash']]); } }, icon('more'))));
  if (a.scripts && a.scripts.length) lrows.push(el('div', { class: 'note' }, 'Este objeto también tiene lógica de la versión anterior (' + a.scripts.length + ' eventos). Sigue funcionando. ',
    el('button', { class: 'linkbtn', onclick: () => { if (confirm('¿Borrar la lógica de la versión anterior?')) { a.scripts = []; commit(); renderInspector(); } } }, 'Borrar')));
  if (a.cat !== 'tile') body.append(...sec('logics', 'Disparadores', ...(lrows.length ? lrows : [el('p', { class: 'note' }, 'Aún no hay disparadores. Toca "Añadir disparador" para que este objeto haga cosas.')])));
  if (a.cat !== 'tile' && (a.cs || []).length && typeof csSection === 'function') body.append(...sec('csharp', 'Scripts de código', ...csSection(a)));
  // ---- botones inferiores ----
  body.append(el('div', { class: 'addbar' },
    el('button', { class: 'addbtn blue', onclick: () => openAddComp(a) }, icon('plus'), ' Componente'),
    a.cat !== 'tile' ? el('button', { class: 'addbtn green', onclick: () => openAddTrigger(a) }, icon('plus'), ' Disparador') : null,
    a.cat !== 'tile' && typeof addCsScript === 'function' ? el('button', { class: 'addbtn purple', title: 'Script de código como en Unity: C#, Python, Java o C++', onclick: () => addCsScript(a) }, icon('plus'), ' Código') : null));
  body.append(el('div', { class: 'btnrow' },
    el('button', { onclick: () => { brush = a.id; tool = 'pintar'; curCat = a.cat; renderTools(); closeDrawers(); } }, icon('brush'), ' Usar'),
    el('button', { onclick: () => { const d = duplicateAsset(a.id); if (d) openInspector(d.id); } }, icon('copy'), ' Duplicar'),
    el('button', { class: 'danger', onclick: () => deleteAsset(a.id) }, icon('trash'), ' Borrar')));
}
// ---- partículas: vista previa en vivo + plantillas ----
function particleHeader(a, c) {
  const PF = Forja.Particles, W = 360, H = 150, cv = el('canvas', { class: 'pfxprev', width: W, height: H }), g = cv.getContext('2d'), list = [];
  const imgFor = (n) => { const as = P.assets.find(x => x.name === n); return as ? (as.image ? Forja.getImg(as.image) : (as.frames && as.frames[0] ? Forja.spriteCanvas(as.frames[0], as.pxSize) : null)) : null; };
  const burst = (n) => PF.emit(list, c, W / 2, 100, 32, 32, n || Math.max(10, Math.floor(parseFloat(c.burstOnStart) || 30)), {});
  let last = performance.now(), acc = 0, auto = 0;
  const tick = (now) => {
    if (!cv.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (cv.offsetParent) {
      if (c.playType !== 'comando') { acc += (parseFloat(c.launchNumPerSec == null ? 30 : c.launchNumPerSec) || 0) * dt; const k = Math.floor(acc); if (k > 0) { acc -= k; PF.emit(list, c, W / 2, 100, 32, 32, k, {}); } }
      else { auto -= dt; if (auto <= 0) { auto = 1.6; burst(); } }
      PF.step(list, dt);
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#17181f'; g.fillRect(0, 0, W, H); g.fillStyle = '#26262e'; g.fillRect(0, 116, W, H - 116);
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.setLineDash([4, 4]); g.strokeRect(W / 2 - 16, 84, 32, 32); g.setLineDash([]);
      PF.draw(g, list, imgFor);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  cv.onclick = () => burst();
  const chips = el('div', { class: 'pfxchips' }, ...Object.entries(PF.presets).map(([k, v]) => el('button', { class: 'pfxchip', onclick: () => {
    Object.assign(c, PF.base, v); delete c.label; commit(); renderInspector(); } }, v.label)));
  return el('div', { class: 'pfxbox' }, cv, el('p', { class: 'note' }, 'Toca la vista previa para soltar una ráfaga. Elige una plantilla y luego ajusta lo que quieras (engranaje = más opciones).'), chips);
}
function nextScriptName(a) { const used = new Set((a.logics || []).map(l => l.name)); let n = (a.logics || []).length + 1; while (used.has('Script ' + n)) n++; return 'Script ' + n; }
function countStmts(list) { let n = 0; (list || []).forEach(s => { n++; ['body', 'then', 'else'].forEach(k => { if (Array.isArray(s[k])) n += countStmts(s[k]); }); (s.branches || []).forEach(b => n += countStmts(Array.isArray(b) ? b : b.body)); }); return n; }
function compSec(key, title, comp, rows, a) {
  const closed = !openComps.has(key) && key !== 'basic' ? closedSecs.has(key) : closedSecs.has(key);
  const head = el('div', { class: 'sec' + (closed ? ' closed' : ''), onclick: () => { closedSecs.has(key) ? closedSecs.delete(key) : closedSecs.add(key); renderInspector(); } },
    el('span', { class: 'tri' }, '▼'), el('span', { class: 'st' }, title),
    el('span', { class: 'sgb', title: 'Opciones y propiedades', onclick: (e) => { e.stopPropagation(); openPropPanel(a, comp); } }, icon('gear', 'sg')));
  return [head, closed ? null : el('div', { class: 'secbody' }, ...rows)];
}
function pickTeam(anchor, a) {
  showMenu(anchor, teamList().map(t => [t[1], () => { a.team = t[0]; commit(); renderInspector(); }, false, t[2]])
    .concat([{ cat: 'Equipos propios' }, ['+ Crear / editar equipos…', () => openTeamsDialog(() => renderInspector()), false, null, 'pencil']]));
}
function compPropRow(a, c, p) {
  const [k, title, type, def, extra] = p;
  if (c[k] === undefined && def !== undefined) c[k] = clone(def);
  const unit = typeof extra === 'string' ? extra : null;
  switch (type) {
    case 'num': return frow(title, el('input', { type: 'number', step: 'any', value: c[k], oninput: (e) => { c[k] = parseFloat(e.target.value) || 0; commitSoon(); } }), unit ? el('span', { class: 'unit' }, unit) : null);
    case 'bool': return frow(title, el('button', { class: 'check', onclick: () => { c[k] = !c[k]; commit(); renderInspector(); } }, c[k] ? icon('check') : ''));
    case 'enum': return frow(title, sIn(c, k, extra === '@teams' ? [['*', 'Todos']].concat(teamList().map(t => [t[0], t[1]])) : extra, renderInspector));
    case 'str': return frow(title, el('input', { type: 'text', value: c[k], oninput: (e) => { c[k] = e.target.value; commitSoon(); } }));
    case 'color': return frow(title, el('input', { type: 'color', value: c[k], oninput: (e) => { c[k] = e.target.value; commitSoon(); } }));
    case 'asset': return frow(title, el('button', { class: 'pickbtn', onclick: (e) => pickAssetMenu(e.currentTarget, (n) => { c[k] = n; commit(); renderInspector(); }) }, c[k] || 'Elegir…'));
    case 'sound': return frow(title, el('button', { class: 'pickbtn', onclick: () => openSoundPicker(c[k], (s) => { c[k] = s; commit(); renderInspector(); }) }, icon('eye', 'snd'), ' ' + soundLabel(c[k])));
    case 'var': return frow(title, sIn(c, k, P.vars.map(v => [v.name, v.name])));
    case 'bones': return el('button', { class: 'bonebtn', onclick: () => openBoneEditor(a.id) }, '🦴 Editar huesos y animaciones');
    case 'anims': return el('button', { class: 'bonebtn anim', onclick: () => openAnimEditor(a.id) }, '🎞 Editar animaciones (' + (1 + (a.anims || []).length) + ')');
    case 'colshape': return colShapeRow(a, c, true, title);
    case 'moveranim': return el('button', { class: 'bonebtn anim', onclick: () => openMoverAnimDialog(a.id, c) }, '🎞 Animación' + moverAnimSummary(c));
    case 'anim': { const names = c.type !== 'Skeleton' ? [[a.mainAnim || 'quieto', (a.mainAnim || 'quieto') + ' (principal)']].concat((a.anims || []).map(x => [x.name, x.name])) : ((a.skeleton && a.skeleton.anims) || []).map(x => [x.name, x.name]); if (c[k] && !names.some(n => n[0] === c[k])) names.push([c[k], c[k] + ' (no existe)']); return frow(title, sIn(c, k, [['', '(ninguna)']].concat(names))); }
    case 'events': {
      if (!Array.isArray(c[k])) c[k] = [];
      return evRows(a, c, k, title, (ref) => openScript(a.id, Object.assign({ kind: 'comp', comp: c.type, prop: k }, ref)), () => renderInspector());
    }
  }
  return frow(title, String(c[k]));
}
function soundLabel(k) { const sp = typeof sndProj === 'function' && sndProj(), my = sp && (sp.sounds || []).find(x => x.id === k); if (my) return '★ ' + my.name; if (typeof FORJA_SOUND_LIST === 'undefined') return k || 'Ninguno'; const s = FORJA_SOUND_LIST.find(x => x[0] === k); return s ? s[1] : (k || 'Ninguno'); }
function pickAssetMenu(anchor, cb, cats) {
  const list = P.assets.filter(x => x.cat !== 'tile' && (!cats || cats.includes(x.cat)));
  const items = []; let cur = null;
  CATS.forEach(([ck, cl]) => { const l = list.filter(x => x.cat === ck); if (!l.length) return; items.push({ cat: cl }); l.forEach(x => items.push([x.name, () => cb(x.name)])); });
  showMenu(anchor, items);
  void cur;
}

// ---- panel "Añadir componente" (pestañas con iconos) ----
let compTab = 'general';
function openAddComp(a) {
  const isUI = a.cat === 'ui';
  const pages = COMP_CATS.map(([k, t, ic]) => ({ k, t, ic, items: Object.entries(COMP_DEFS).filter(([type, d]) => d.cat === k && (!d.only || d.only.includes(a.cat)) && (isUI ? (k === 'ui' || type === 'GameLabel') : k !== 'ui')) })).filter(p => p.items.length);
  if (!pages.some(p => p.k === compTab)) compTab = pages[0].k;
  const render = () => {
    const pg = pages.find(p => p.k === compTab);
    dlg.body.innerHTML = '';
    dlg.body.append(el('div', { class: 'ctabs' }, ...pages.map(p => el('button', { class: 'ctab' + (p.k === compTab ? ' on' : ''), onclick: () => { compTab = p.k; render(); } }, icon(p.ic), el('span', {}, p.t)))),
      el('div', { class: 'cgrid' }, ...pg.items.map(([type, d]) => {
        const has = !!getComp(a, type);
        return el('button', { class: 'ccell' + (has ? ' has' : ''), onclick: () => {
          if (has) { toast('Ya tiene ' + d.title); return; }
          a.comps.push(compDefaults(type));
          if (type === 'Skeleton' && !(a.skeleton && a.skeleton.bones && a.skeleton.bones.length)) { a.skeleton = Forja.humanoid(a.w, a.h); setTimeout(() => openBoneEditor(a.id), 250); }
          if (d.needs && !getComp(a, d.needs)) a.comps.push(compDefaults(d.needs));
          closedSecs.delete('c_' + type);
          commit(); closeDialog(dlg); renderInspector(); toast('✓ ' + d.title + ' añadido');
        } }, d.title, has ? el('span', { class: 'chk' }, '✔') : null);
      })));
  };
  const dlg = openDialog('Añadir componente');
  render();
}
// ---- panel "Disparadores" ----
function openAddTrigger(a) {
  let sel = null;
  const dlg = openDialog('Disparadores', () => {
    if (!sel) return;
    const lg = { id: uid(), trig: sel.trig, body: [], name: nextScriptName(a) };
    if (sel.trig === 'every') lg.sec = 1;
    if (sel.trig === 'touch') lg.filter = '*';
    if (sel.trig === 'propChange') lg.prop = 'GameObject.x';
    if (sel.arg === 'key') lg.key = 'KeyX';
    if (sel.trig === 'func') { const used = new Set((a.logics || []).filter(l => l.trig === 'func').map(l => l.fname)); let n = 1; while (used.has('funcion' + n)) n++; lg.fname = 'funcion' + n; }
    a.logics = a.logics || []; a.logics.push(lg);
    commit(); closeDialog(dlg); renderInspector();
    openScript(a.id, { kind: 'logic', id: lg.id });
  });
  const list = el('div', { class: 'tlist' });
  TRIGGERS.forEach(t => {
    if (!t.trig) { list.append(el('div', { class: 'ttitle' }, t.title)); return; }
    const used = t.trig === 'start' && false;
    const cell = el('div', { class: 'tcell' + (used ? ' dis' : ''), onclick: () => { sel = t; list.querySelectorAll('.tcell').forEach(c => c.classList.toggle('on', c === cell)); } }, el('span', { class: 'radio' }), t.title);
    list.append(cell);
  });
  dlg.body.append(list);
  const first = list.querySelector('.tcell'); if (first) { first.classList.add('on'); sel = TRIGGERS[1]; }
}

// ---- diálogos con animación ----
function openDialog(title, onOk) {
  const back = el('div', { class: 'dlgback' });
  const box = el('div', { class: 'dlg' });
  const bodyEl = el('div', { class: 'dlgbody' });
  box.append(el('div', { class: 'dlghead' }, el('span', {}, title), el('button', { class: 'x', onclick: () => closeDialog(d) }, icon('close'))), bodyEl);
  if (onOk) box.append(el('div', { class: 'dlgfoot' }, el('button', { class: 'okbtn', onclick: onOk }, 'Ok')));
  back.append(box); document.body.append(back);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(d); });
  const d = { back, box, body: bodyEl };
  animIn(box, 'pop');
  return d;
}
function closeDialog(d) { animOut(d.box, 'pop', () => d.back.remove()); }

// ---- selector de sonidos (SelectSoundPanel) ----
function openSoundPicker(cur, cb, music) {
  const dlg = openDialog(music ? 'Elegir música' : 'Seleccionar SFX', () => { closeDialog(dlg); cb(cur); });
  const groups = {};
  // sonidos y canciones importados por ti
  const mine = el('div', { class: 'sndgrid' });
  const pick = (k, cell) => { cur = k; uiSoundPlay(k); dlg.body.querySelectorAll('.sndcell').forEach(c => c.classList.toggle('on', c === cell)); };
  const SP = sndProj();
  (SP.sounds || []).forEach(sd => { const cell = el('button', { class: 'sndcell mine' + (sd.id === cur ? ' on' : ''), onclick: (e) => pick(sd.id, e.currentTarget),
    oncontextmenu: (e) => { e.preventDefault(); showMenu(e.currentTarget, [['Cambiar nombre', () => askText('Nombre del sonido', sd.name, (v) => { sd.name = v.slice(0, 40); sndCommit(); cell.textContent = '★ ' + sd.name; }), false, null, 'pencil'],
      ['Quitar del juego', () => { SP.sounds.splice(SP.sounds.indexOf(sd), 1); sndCommit(); cell.remove(); }, true, null, 'trash']]); } }, '★ ' + sd.name); mine.append(cell); });
  mine.append(el('button', { class: 'sndcell add', onclick: () => importSoundFile((id) => { closeDialog(dlg); cb(id); }) }, '＋ Importar (mp3, ogg, wav)'));
  dlg.body.append(el('div', { class: 'ttitle' }, 'Mis sonidos y músicas'), mine);
  (typeof FORJA_SOUND_LIST !== 'undefined' ? FORJA_SOUND_LIST : []).forEach(([k, lab, g]) => { (groups[g] = groups[g] || []).push([k, lab]); });
  const wrap = el('div', { class: 'sndlist' });
  Object.entries(groups).forEach(([g, list]) => {
    wrap.append(el('div', { class: 'ttitle' }, g));
    const grid = el('div', { class: 'sndgrid' });
    list.forEach(([k, lab]) => grid.append(el('button', { class: 'sndcell' + (k === cur ? ' on' : ''), onclick: (e) => { cur = k; uiSoundPlay(k); grid.parentNode.querySelectorAll('.sndcell').forEach(c => c.classList.toggle('on', c === e.currentTarget)); } }, '♪ ' + lab)));
    wrap.append(grid);
  });
  dlg.body.append(wrap);
}
let uiSndA = null;
function uiSoundPlay(k) { try { if (uiSndA) uiSndA.pause(); const a = uiSndA = new Audio(CUSTOM_SOUNDS[k] || FORJA_SOUNDS[k]); a.volume = 0.8; a.play().catch(() => { }); } catch (e) { } }

// ===================== biblioteca de UI =====================
function uiLibrary() {
  const U = (id, name, w, h, comps, extra) => Object.assign({ id: 'ui_' + id, cat: 'ui', name, team: 'neutral', frames: [], pxSize: 16, fps: 6, w, h, layer: 10, flip: false, shape: 'ninguna', color: '#ffffff',
    text: '', fontSize: 22, textColor: '#ffffff', scripts: [], logics: [], comps: comps.map(c => Object.assign(compDefaults(c[0]), c[1] || {})) }, extra || {});
  return [
    U('boton', 'Botón', 160, 56, [['GameButton', { text: 'Botón' }]]),
    U('btn_a', 'Botón A (saltar)', 84, 84, [['GameButton', { text: 'A', size: 30, color: '#7ff7c4', radius: 42, key: 'Space' }]]),
    U('btn_b', 'Botón B (atacar)', 72, 72, [['GameButton', { text: 'B', size: 26, color: '#ff8095', radius: 36, key: 'KeyX' }]]),
    U('joystick', 'Joystick', 130, 130, [['GameTouchPad']]),
    U('texto', 'Texto', 220, 40, [['GameLabel', { text: 'Puntos: {puntos}', size: 26 }]]),
    U('panel', 'Panel', 320, 220, [['GamePanel']], { layer: 5 }),
    U('barra', 'Barra de progreso', 200, 26, [['GameProgress', {}]]),
    U('deslizador', 'Deslizador', 200, 36, [['GameSlider']]),
    U('interruptor', 'Interruptor', 76, 40, [['GameToggle']]),
    U('caja', 'Caja de texto', 240, 48, [['GameEditBox']]),
    U('imagen', 'Imagen', 64, 64, [], { shape: 'rect', color: '#ffd43b' })
  ];
}
function ensureUILibrary(p) {
  const have = new Set(p.assets.map(a => a.id));
  uiLibrary().forEach(a => { if (!have.has(a.id)) p.assets.push(a); });
}

// ===================== Atributos básicos =====================
// [clave, título, tipo, defecto, extra, avanzado]
function basicDefs(a) {
  const tile = a.cat === 'tile', ui = a.cat === 'ui';
  const L = [['name', 'Nombre', 'str', ''], ['desc', 'Descripción', 'str', '', null, 1], ['team', 'Equipo', 'team', 'neutral']];
  if (!tile) L.push(['size', 'Tamaño', 'size'], ['angle', 'Ángulo', 'num', 0, 'grados', 1]);
  if (oeHasBody(a)) L.push(['_shape', 'Forma (colisión)', 'colshape']);
  L.push(['tint', 'Color', 'color', '#ffffff', null, 1], ['blend', 'Modo de mezcla', 'enum', 'normal', [['normal', 'Normal'], ['aditivo', 'Aditivo (brilla)'], ['multiplicar', 'Multiplicar (oscurece)'], ['pantalla', 'Pantalla (aclara)']], 1],
    ['opacity', 'Opacidad', 'num', 100, '%', 1], ['smooth', 'Suavizado de imagen', 'enum', '', [['', 'Automático'], ['si', 'Suave (fotos, dibujos HD)'], ['no', 'Pixelado (pixel art)']], 1]);
  if (!tile) L.push(['active', 'Activo', 'bool', true, null, 1], ['collide', 'Colisión física (chocar con suelo y bloques)', 'bool', true, null, 1], ['contacts', 'Detectar contactos (tocar / ser tocado)', 'bool', true, null, 1], ['layer', 'Capa', 'num', 0], ['fps', 'Animación fps', 'num', 6]);
  if (a.sheet) L.push(['frames', 'Cuadros (de / a)', 'frames']);
  if (!tile && !ui) L.push(['_anims', 'Animaciones', 'animsbtn']);
  if (!tile && !ui) L.push(['flip', 'Mirar al moverse', 'bool', true], ['template', 'Solo se crea con comandos', 'bool', false], ['always', 'Siempre activo (aunque esté lejos)', 'bool', false, null, 1]);
  if (!tile) L.push(['startEvents', 'Cuando se crea el objeto', 'events', [], null, 1], ['destroyEvents', 'Cuando es destruido', 'events', [], null, 1], ['broadcastEvents', 'Al recibir la transmisión', 'events', [], null, 1]);
  return L;
}
function isDefault(v, def) { if (Array.isArray(def)) return !Array.isArray(v) || !v.length; if (v === undefined || v === null || v === '') return true; return v === def; }
function propVisible(holder, vis, p) { if (!p[5]) return true; if (vis && vis.includes(p[0])) return true; return !isDefault(holder[p[0]], p[3]); }
function basicRow(a, p) {
  const [k, title, type, def, extra] = p;
  switch (type) {
    case 'team': { const team = teamInfo(a.team || 'neutral'); return frow(title, el('button', { class: 'team', style: 'background:' + team[2], onclick: (e) => pickTeam(e.currentTarget, a) }, team[1])); }
    case 'size': return frow(title, nIn(a, 'w', 'half'), nIn(a, 'h', 'half'));
    case 'colshape': return colShapeRow(a, a, false, title);
    case 'frames': return frow(title, nIn(a, 'animFrom', 'half'), nIn(a, 'animTo', 'half'));
    case 'animsbtn': return frow(title, el('button', { class: 'evbtn', onclick: () => openAnimEditor(a.id) }, '🎞 ' + (1 + (a.anims || []).length) + ' ›'));
    case 'bool': if (a[k] === undefined) a[k] = def; return frow(title, chk(a, k, renderInspector));
    case 'events': {
      if (!Array.isArray(a[k])) a[k] = [];
      return evRows(a, a, k, title, (ref) => openScript(a.id, Object.assign({ kind: 'comp', comp: 'GameObject', prop: k }, ref)), () => renderInspector());
    }
  }
  if (a[k] === undefined && def !== undefined) a[k] = def;
  return compPropRow(a, a, p, true);
}
// SelectAdvPropertyPanel: el engranaje muestra todas las propiedades y deja elegir cuáles se ven
function openPropPanel(a, comp) {
  const d = comp ? COMP_DEFS[comp.type] : null;
  const defs = comp ? d.props : basicDefs(a);
  const holder = comp || a, key = comp ? '_vis' : 'basicVis';
  const vis = new Set(holder[key] || []);
  defs.forEach(p => { if (p[5] && !isDefault(holder[p[0]], p[3])) vis.add(p[0]); });
  const dlg = openDialog(comp ? d.title : 'Atributos básicos');
  if (comp && d.tip) dlg.body.append(el('p', { class: 'ptip' }, d.tip));
  dlg.body.append(el('div', { class: 'ttitle' }, 'Propiedades que se muestran'));
  const list = el('div', { class: 'proplist' });
  defs.forEach(p => {
    const fixed = !p[5], on = fixed || vis.has(p[0]);
    const row = el('div', { class: 'propcell' + (fixed ? ' fixed' : '') + (on ? ' on' : ''), onclick: () => { if (fixed) return; if (vis.has(p[0])) vis.delete(p[0]); else vis.add(p[0]); row.classList.toggle('on'); } },
      el('span', { class: 'pbox' }), el('span', { class: 'pt' }, p[1]), el('span', { class: 'pk' }, fixed ? 'siempre' : (p[2] === 'events' ? 'script' : 'opcional')));
    list.append(row);
  });
  dlg.body.append(list);
  const apply = () => { holder[key] = [...vis].filter(k => defs.some(p => p[0] === k && p[5])); defs.forEach(p => { if (p[5] && !vis.has(p[0]) && !Array.isArray(p[3])) { if (p[3] !== undefined) holder[p[0]] = clone(p[3]); } }); commit(); closeDialog(dlg); renderInspector(); };
  const foot = el('div', { class: 'propfoot' });
  if (comp) {
    foot.append(el('button', { class: 'pfb', onclick: () => { const i = a.comps.indexOf(comp); if (i > 0) { a.comps.splice(i - 1, 0, a.comps.splice(i, 1)[0]); commit(); closeDialog(dlg); renderInspector(); } } }, 'Subir'),
      el('button', { class: 'pfb', onclick: () => { confirmDlg('¿Restablecer "' + d.title + '" a sus valores iniciales?', () => { const keep = comp._vis; Object.keys(comp).forEach(k => { if (k !== 'type') delete comp[k]; }); Object.assign(comp, compDefaults(comp.type)); comp._vis = keep; commit(); closeDialog(dlg); renderInspector(); }); } }, 'Restablecer'),
      el('button', { class: 'pfb red', onclick: () => confirmDlg('¿Borrar el componente "' + d.title + '"?', () => { a.comps.splice(a.comps.indexOf(comp), 1); commit(); closeDialog(dlg); renderInspector(); }, 'Borrar') }, 'Borrar'));
  } else foot.append(el('button', { class: 'pfb', onclick: () => { vis.clear(); defs.forEach(p => { if (p[5]) vis.add(p[0]); }); list.querySelectorAll('.propcell:not(.fixed)').forEach(r => r.classList.add('on')); } }, 'Mostrar todo'));
  foot.append(el('button', { class: 'pfb ok', onclick: apply }, 'Confirmar'));
  dlg.box.append(foot);
}

// ===================== teclas =====================
const KEY_LIST = [['any', 'Cualquier tecla'], ['Space', 'Espacio'], ['Enter', 'Enter'], ['ArrowUp', '↑ Arriba'], ['ArrowDown', '↓ Abajo'], ['ArrowLeft', '← Izquierda'], ['ArrowRight', '→ Derecha'],
  ['ShiftLeft', 'Shift'], ['ControlLeft', 'Ctrl'], ['AltLeft', 'Alt'], ['Tab', 'Tab'], ['Backspace', 'Borrar']]
  .concat('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => ['Key' + c, c]), '0123456789'.split('').map(c => ['Digit' + c, c]), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => ['F' + n, 'F' + n]));
function keyName(k) { const f = KEY_LIST.find(x => x[0] === k); return f ? f[1] : (k || 'X').replace(/^Key|^Digit/, ''); }
// selector de tecla: lista + "pulsa una tecla" para capturarla
function keySel(obj, k, onch) {
  const s = el('select', { class: 'pillsel keysel', onchange: (e) => {
    if (e.target.value === '__cap') { e.target.value = obj[k] || 'KeyX'; captureKey((code) => { obj[k] = code; commit(); if (onch) onch(); }); return; }
    obj[k] = e.target.value; commit(); if (onch) onch(); } },
    ...(KEY_LIST.some(x => x[0] === obj[k]) || !obj[k] ? [] : [el('option', { value: obj[k], selected: true }, keyName(obj[k]))]),
    ...KEY_LIST.map(([v, l]) => el('option', { value: v, selected: (obj[k] || 'KeyX') === v }, l)),
    el('option', { value: '__cap' }, '⌨ Pulsar una tecla…'));
  return s;
}
function captureKey(cb) {
  const dlg = openDialog('Pulsa la tecla');
  dlg.body.append(el('p', { class: 'cfmsg' }, 'Pulsa en el teclado la tecla que quieres usar…'));
  const h = (e) => { e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', h, true); closeDialog(dlg); cb(e.code); };
  window.addEventListener('keydown', h, true);
}

// ---- un evento puede tener varios scripts con nombre (para ordenar). Se guardan dentro del evento como
//      bloques "📜 Script al mismo tiempo" con nombre, así todos los motores (HTML, APK, .exe) ya los entienden.
function evRows(a, holder, k, title, open, redraw) {
  if (!Array.isArray(holder[k])) holder[k] = [];
  const list = holder[k], named = list.filter(x => x.t === 'sub' && x.named), mainN = countStmts(list.filter(x => !(x.t === 'sub' && x.named)));
  const save = () => { commit(); redraw(); };
  const addNamed = () => { const used = new Set(named.map(x => x.name)); let n = named.length + 2; while (used.has('Script ' + n)) n++;
    askText('Nombre del nuevo script', 'Script ' + n, (v) => { const sb = { t: 'sub', mode: 'paralelo', named: true, id: uid(), name: (v || 'Script').slice(0, 40), body: [] };
      let at = 0; while (at < list.length && list[at].t === 'sub' && list[at].named) at++; list.splice(at, 0, sb); save(); open({ sub: sb.id }); }); };
  const main = el('div', { class: 'evline' }, el('button', { class: 'evbtn', onclick: () => open({}) }, mainN ? mainN + (mainN === 1 ? ' bloque ›' : ' bloques ›') : (named.length ? 'Principal ›' : '+ Añadir')),
    el('button', { class: 'evadd', title: 'Otro script para este mismo evento (con nombre, para ordenar)', onclick: addNamed }, '+'));
  const rows = named.map(sb => el('div', { class: 'lgrow evsub', onclick: () => open({ sub: sb.id }) },
    el('span', { class: 'lgt' }, el('b', {}, '📜 ' + sb.name)), el('span', { class: 'lgn' }, countStmts(sb.body) + (countStmts(sb.body) === 1 ? ' bloque' : ' bloques')),
    el('button', { class: 'lgmore', onclick: (e) => { e.stopPropagation(); showMenu(e.currentTarget, [
      ['Editar script', () => open({ sub: sb.id }), false, null, 'pencil'],
      ['Cambiar nombre', () => askText('Nombre del script', sb.name, (v) => { sb.name = (v || sb.name).slice(0, 40); save(); }), false, null, 'pencil'],
      ['Duplicar', () => { const d = clone(sb); d.id = uid(); d.name = sb.name + ' (copia)'; list.splice(list.indexOf(sb) + 1, 0, d); save(); }, false, null, 'copy'],
      ['Subir', () => { const i = list.indexOf(sb); if (i > 0 && list[i - 1].named) { list.splice(i, 1); list.splice(i - 1, 0, sb); save(); } }, false, null, null],
      ['Borrar', () => { if (!sb.body.length || confirm('¿Borrar el script "' + sb.name + '"?')) { list.splice(list.indexOf(sb), 1); save(); } }, true, null, 'trash']]); } }, icon('more'))));
  return el('div', { class: 'evgroup' }, frow(title, main), ...rows);
}
