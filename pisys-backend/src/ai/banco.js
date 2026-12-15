// Banco de ítems propios (español) para el modo simulado y como guía de formato.
// IPIP-NEO: escalas del modelo de cinco factores (el IPIP es de dominio público). ICAR: razonamiento. SJT: juicio situacional.
export const ESCALAS = ['apertura', 'responsabilidad', 'extraversion', 'amabilidad', 'neuroticismo'];

export const IPIP = [
  ['apertura', 'Tengo una imaginación muy activa.', false], ['apertura', 'Disfruto aprendiendo cosas nuevas.', false],
  ['apertura', 'Prefiero seguir rutinas conocidas antes que probar métodos distintos.', true], ['apertura', 'Me interesan las ideas abstractas.', false],
  ['responsabilidad', 'Siempre llego preparado/a a mis tareas.', false], ['responsabilidad', 'Presto atención a los detalles.', false],
  ['responsabilidad', 'Dejo mis cosas desordenadas.', true], ['responsabilidad', 'Cumplo mis compromisos dentro de los plazos acordados.', false],
  ['extraversion', 'Me siento cómodo/a entre mucha gente.', false], ['extraversion', 'Inicio conversaciones con facilidad.', false],
  ['extraversion', 'Hablo poco con personas que no conozco.', true], ['extraversion', 'Aporto energía a los equipos en que trabajo.', false],
  ['amabilidad', 'Me interesan las personas.', false], ['amabilidad', 'Siento empatía por los demás.', false],
  ['amabilidad', 'Me cuesta ponerme en el lugar de otros.', true], ['amabilidad', 'Trato de ayudar a mis compañeros de trabajo.', false],
  ['neuroticismo', 'Me estreso con facilidad.', false], ['neuroticismo', 'Me preocupo por muchas cosas.', false],
  ['neuroticismo', 'Me mantengo tranquilo/a bajo presión.', true], ['neuroticismo', 'Mi ánimo cambia con frecuencia.', false],
].map(([escala, texto, inverso]) => ({ escala, texto, inverso }));

export const ICAR = [
  { texto: 'En la serie 2, 4, 8, 16, ¿qué número sigue?', opciones: ['24', '30', '32', '64'], correcta: 2 },
  { texto: 'En la serie 3, 6, 9, 12, ¿qué número sigue?', opciones: ['14', '15', '16', '18'], correcta: 1 },
  { texto: 'En la serie A, C, E, G, ¿qué letra sigue?', opciones: ['H', 'J', 'K', 'I'], correcta: 3 },
  { texto: 'Todos los salmones son peces y ningún pez es mamífero. Entonces:', opciones: ['Algún salmón es mamífero', 'Todos los mamíferos son salmones', 'Ningún salmón es mamífero', 'Algún pez es mamífero'], correcta: 2 },
  { texto: 'Un lote de 120 kg se reparte en cajas de 8 kg. ¿Cuántas cajas se llenan?', opciones: ['12', '14', '16', '15'], correcta: 3 },
  { texto: 'Si 5 operarios empacan 100 cajas en una hora, ¿cuántas cajas empacan 10 operarios en una hora al mismo ritmo?', opciones: ['150', '250', '200', '500'], correcta: 2 },
  { texto: 'Ana es mayor que Beto y Beto es mayor que Carla. ¿Quién es la menor?', opciones: ['Carla', 'Beto', 'Ana', 'No se puede saber'], correcta: 0 },
  { texto: 'En la serie 1, 1, 2, 3, 5, 8, ¿qué número sigue?', opciones: ['11', '12', '15', '13'], correcta: 3 },
];

export const SJT = [
  {
    escenario: 'Detectas que un lote no cumple la temperatura de la cadena de frío justo antes del despacho.',
    opciones: [
      { texto: 'Despachas igual para no atrasar al cliente.', efectividad: 1 },
      { texto: 'Detienes el lote, registras la desviación y avisas a tu jefatura.', efectividad: 4 },
      { texto: 'Reprogramas el despacho y avisas después de unas horas.', efectividad: 3 },
      { texto: 'Esperas a que otra persona lo note.', efectividad: 1 },
    ],
  },
  {
    escenario: 'Un cliente reclama por un retraso y la persona responsable de su cuenta está ausente.',
    opciones: [
      { texto: 'Le indicas que vuelva a llamar otro día.', efectividad: 1 },
      { texto: 'Tomas el reclamo, revisas el estado del pedido y le das un plazo realista, informando luego a tu compañero/a.', efectividad: 4 },
      { texto: 'Le prometes una solución inmediata sin revisar nada.', efectividad: 2 },
      { texto: 'Derivas el reclamo a la jefatura sin más contexto.', efectividad: 2 },
    ],
  },
  {
    escenario: 'Tu jefatura te pide un informe urgente y tienes otra tarea que vence hoy.',
    opciones: [
      { texto: 'Haces ambas sin avisar, aunque alguna quede incompleta.', efectividad: 2 },
      { texto: 'Explicas tus plazos y acuerdas con tu jefatura qué prioridad corresponde.', efectividad: 4 },
      { texto: 'Dejas la tarea que vence hoy para otro día.', efectividad: 1 },
      { texto: 'Pides a un compañero que haga una de las tareas sin explicarle el contexto.', efectividad: 2 },
    ],
  },
  {
    escenario: 'Notas que un compañero omite un paso del procedimiento de calidad.',
    opciones: [
      { texto: 'No dices nada para evitar conflictos.', efectividad: 1 },
      { texto: 'Hablas con él de forma respetuosa y, si persiste, informas a la jefatura.', efectividad: 4 },
      { texto: 'Informas directamente a la jefatura sin hablar con él.', efectividad: 3 },
      { texto: 'Repites tú el paso en silencio.', efectividad: 2 },
    ],
  },
];
