# JC Gestión 2.0 — Validación antes de publicar
## Hecho en la rama de pruebas
- Navegación móvil y escritorio, inicio y directorio de músicos.
- Accesos a repertorios, temporadas y conciertos conservados.
- Fuente común de historial, estadísticas, matriz y exportaciones administrativas, con estados y PIN; no modifica Supabase.
- Filtros compartidos entre historial y análisis; recálculo tras revisiones y validación del período de exportación.
- Matriz renderizada al abrirla; consultas paginadas sin segunda paginación; sondeos de asistencia solo en la vista operativa.
- Ajustes de jerarquía visual, formularios y acciones en móviles.
## Límites
- El denominador de músicos manuales conserva la regla anterior: cada músico manual activo se considera convocado a cada evento publicado finalizado. No hay plantilla histórica individual de músicos manuales. No fusionar identidades por nombre.
- Los ensayos se incluyen una vez finalizada su ventana de fichaje de 30 minutos; los informes personales del portal conservan su RPC anterior.
- La fuente común solicita el PIN por evento en lotes de seis. En períodos largos podría ser necesaria una RPC agregada; no desplegar SQL sin pruebas.
- La interfaz nueva utiliza CSS compatible con los anteriores; consolidación total y carga diferida de módulos todavía pendientes.
## Pruebas necesarias (no ejecutarlas con datos de producción)
- Confirmar login Google en el dominio exacto de preview.
- Desktop, iPhone y Android: navegar por todos los apartados, incluida área musical/repertorios, configuración/temporadas.
- Eventos: crear/editar ensayo, procesión, concierto, extraordinario en entorno aislado; QR antes/durante/después, cuenta/PIN, duplicados, cierre y caducidad.
- Comparar estadísticas, historial, matriz, CSV y PDF en idéntico período/categoría; revisar justificación, incidencia y sin fichaje.
- Directo: añadir, corregir, quitar y sincronizar sin conexión, finalizar y conservar histórico.
- Verificar roles, acceso anónimo, datos existentes, tiempos de carga y regresión móvil.
- No fusionar PR hasta que se validen las funciones críticas.

## Continuación del 11 de diciembre
- Agenda: lista de actividades del día y accesos directos a ficha y QR.
- Archivo de una publicación y ventana de asistencia permanecen independientes.
- Historial de cambios (100 últimos registros), Excel y tabla de permisos se consultan bajo demanda; se mantiene la carga inicial de catálogo/conciertos para compatibilidad con el directo.
- Recargas de asistencia serializadas, respuestas de detalle protegidas contra resultados fuera de orden y conservación de desplegables abiertos.
- Pruebas estáticas de los contratos de navegación, carga diferida y ventana de fichaje. Pendiente prueba en navegador con sesión o datos simulados y consolidación completa de CSS/JS.

## Simplificación y regresión adicional
- Asistencia: búsqueda por título/lugar, tipo por defecto Todas, paginación visual de 25 actividades y orden inverso para histórico.
- Ficha: regreso a Agenda y edición de publicación/archivo/directo visibles; justificaciones agrupadas con contador de pendientes.
- Hoy incluye PIN y avisa explícitamente si no se ha podido consultar el PIN.
- Nueva prueba de navegador con backend simulado y fixture ampliado para PIN y filtros/rangos. Pendiente ejecución real en Chromium.

## Actividad individual de músicos
- Directorio: botón Ver actividad con resumen, período, estadísticas por tipo, evolución mensual, historial filtrable y acceso al evento.
- Reutiliza el cálculo común y no modifica datos. Las fichas manuales inactivas no tienen denominador histórico fiable; se indica expresamente.
- Tres pruebas de cálculo individual; pendiente prueba visual y autenticada en preview.
