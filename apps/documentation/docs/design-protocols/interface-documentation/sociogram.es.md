---
title: Sociograma
navOrder: 9
translatedFrom: 4a2c573a5f6429e6c0625de42da28e8c0433a447
---

<InterfaceSummary type="Sociogram">

<InterfaceMeta type="Intérprete de nombres y generador de vínculos" creates="Vínculos de varios tipos, posiciones de los nodos y datos de atributos booleanos sobre uno o varios tipos de nodo" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

Las interfaces «Sociograma» y [«Narrativa»](/es/design-protocols/interface-documentation/narrative) son las dos interfaces de visualización basadas en un lienzo de Network Canvas. En una etapa «Sociograma», quienes participan construyen la imagen espacial de su red colocando a sus álteres (cada persona a la que se nombra durante la entrevista) en un lienzo y dibujando los vínculos que los unen. La interfaz «Narrativa» es su complemento de solo visualización: vuelve a mostrar una red que la persona participante ya ha dispuesto, para conversar abiertamente sobre ella en un diálogo que guía quien investiga, sin recoger datos nuevos.

En una etapa «Sociograma», quienes participan colocan a sus álteres y dibujan los vínculos que los unen. La interfaz puede crear uno o varios tipos de vínculo entre los álteres, y puede recoger datos de atributos booleanos resaltando los álteres en los que el valor de una variable es verdadero.

<AppOnly app="current">

En un protocolo del esquema 9, una etapa «Sociograma» puede mostrar nodos de más de un tipo en el mismo lienzo, como personas y los lugares donde se reúnen. Eliges los tipos de nodo al configurar la etapa.

</AppOnly>

## Configuración {#configuring}

Una etapa «Sociograma» se construye a partir de una o varias [preguntas](/es/design-protocols/key-concepts/prompts). Cada pregunta plantea una tarea en el lienzo, como colocar nodos, dibujar un tipo concreto de vínculo o marcar un atributo, y la persona participante va pasando por las preguntas una tras otra. Algunos ajustes son comunes a toda la etapa (el fondo y el modo de disposición); el resto se configura en cada pregunta.

<AppOnly app="current">

### La disposición {#the-layout}

En un protocolo del esquema 9, una etapa «Sociograma» usa una sola **disposición**. Una disposición es un conjunto de posiciones de nodos que tiene un nombre y que está en el [libro de códigos](/es/design-protocols/key-concepts/codebook#layouts). La etapa guarda en la disposición que eliges en la sección **Disposición** la posición de cada nodo que coloca la persona participante, y todas las preguntas de la etapa usan esa disposición, así que las posiciones se conservan de una pregunta a la siguiente. Una etapa «Sociograma» o «Compositor de redes» posterior, o una vista predefinida de una etapa «Narrativa», que use la misma disposición muestra los nodos donde se colocaron.

Elige una disposición existente, o escribe un nombre nuevo en el selector para crear una. Para recoger una segunda colocación de los mismos nodos, añade otra etapa «Sociograma» que use una disposición distinta.

Las posiciones se guardan como coordenadas normalizadas que un [fondo SVG adaptable](/es/design-protocols/tutorials/responsive-svg-backgrounds#classify-nodes-from-their-coordinates) permite convertir en zonas con significado durante el análisis.

### Tareas de las preguntas {#prompt-tasks}

Cada pregunta tiene una tarea, que eliges en **Tipo de tarea**. Es una de las siguientes:

- **Colocar nodos**: la persona participante arrastra nodos al lienzo y los mueve. En el modo manual, también puede volver a arrastrar nodos a la reserva. Esta es la tarea de una pregunta nueva.
- **Nominar nodos**: la persona participante toca nodos para nominarlos. Cada toque cambia un atributo booleano entre verdadero y falso.
- **Conectar nodos**: la persona participante toca dos nodos para crear un vínculo del tipo que eliges en **Tipo de vínculo que se crea**.

Durante una tarea de nominación o de conexión, la persona participante también puede colocar nodos igual que durante una tarea de colocación. Para impedirlo, desactiva **Permitir cambiar la posición de los nodos** en la pregunta. En ese caso, los nodos colocados no se pueden mover durante la pregunta, y los nodos que siguen en la reserva no se pueden colocar.

Solo se pueden nominar o conectar los nodos que ya están en el lienzo. Si la etapa es la primera que usa su disposición, está en modo manual y su primera pregunta no permite a la persona participante colocar nodos, Architect muestra la alerta «Los nodos no se colocan antes de esta tarea».

</AppOnly>

<AppOnly app="classic">

### El atributo de disposición {#the-layout-variable}

Cada pregunta tiene un **atributo de disposición**, que almacena la posición de cada nodo en el lienzo como un par de coordenadas. Ahí se registran los datos espaciales que recoges en la etapa «Sociograma».

Si usas el mismo atributo de disposición en todas las preguntas de una etapa, la posición de cada nodo se conserva cuando la persona participante pasa de una tarea a otra, de modo que va perfeccionando una única disposición compartida. Si quieres medidas espaciales independientes, asigna a cada pregunta un atributo de disposición distinto: reutilizar un atributo sustituye las coordenadas anteriores. Las posiciones se almacenan como coordenadas normalizadas que un [fondo SVG adaptable](/es/design-protocols/tutorials/responsive-svg-backgrounds#classify-nodes-from-their-coordinates) permite convertir en zonas con significado durante el análisis.

</AppOnly>

### Colocación automática o manual {#automatic-or-manual-positioning}

Un ajuste de la etapa, **Modo de disposición**, decide cómo llegan los nodos al lienzo al principio:

- **Modo manual** coloca todos los nodos en una reserva situada en el borde de la pantalla. La persona participante arrastra cada nodo al lienzo para colocarlo, y puede volver a arrastrar un nodo a la reserva para quitarlo. Puedes ordenar la reserva para que los nodos se ofrezcan en un orden determinado.
- **Modo automático** coloca los nodos sin que intervenga la persona participante, con una disposición dirigida por fuerzas que simula atracción y repulsión al abrirse la etapa. La persona participante puede pausar y reanudar la simulación durante la entrevista, y ajustar posiciones concretas mientras está en pausa.

### Fondo {#background}

Una etapa «Sociograma» puede tener como fondo una serie de círculos concéntricos o una imagen de fondo personalizada. Para el fondo de círculos concéntricos, eliges cuántos círculos se dibujan y, si quieres, puedes ajustar su espaciado para que los anillos centrales sean proporcionalmente más grandes. Como imagen de fondo funciona mejor un SVG adaptable, porque mantiene legibles las zonas y las etiquetas cuando el lienzo cambia de forma entre la orientación vertical y la horizontal (consulta [Crear imágenes de fondo adaptables](/es/design-protocols/tutorials/responsive-svg-backgrounds)).

<GoodPractice>

Plantéate personalizar el fondo para orientar a quienes participan en la actividad o para dar significado a la disposición; por ejemplo, dividiendo el lienzo en cuadrantes o en contextos sociales con los que después se puedan interpretar las posiciones de los nodos.

</GoodPractice>

<AppOnly app="current">

Para ordenar los nodos que aún no se han colocado, activa la sección **Ordenar nodos sin colocar** de la pregunta. La sección está cerrada en una pregunta nueva y abierta en una pregunta que ya tiene reglas de orden. Cuando la etapa muestra varios tipos de nodo, la sección contiene una única lista de reglas de orden que abarca todos los tipos de nodo. El selector **Atributo** agrupa los atributos por tipo de nodo, y una regla sobre un atributo solo se aplica a los nodos de ese tipo. Para establecer el orden en que aparecen los tipos en la reserva, elige **Tipo de nodo** en el selector **Atributo**. Las reglas se aplican en el orden en que aparecen, y una regla sobre un atributo sitúa los nodos de su tipo de nodo por delante de los nodos de todos los demás tipos, así que pon primero la regla **Tipo de nodo**. Si no estableces un orden, los tipos siguen el orden en que los enumera la etapa.

</AppOnly>

### Crear y mostrar vínculos {#creating-and-displaying-edges}

Al tocar un nodo, la persona participante puede dibujar vínculos. En una pregunta configurada para la **creación de vínculos**, al tocar un nodo y después otro se crea entre ellos un vínculo del tipo elegido; al volver a tocar el mismo par, el vínculo se elimina. Cada pregunta de creación de vínculos crea un único tipo de vínculo, así que usa una pregunta distinta para cada tipo de relación que quieras recoger.

<AppOnly app="current">

Si el tipo de vínculo que se crea es [dirigido](/es/design-protocols/key-concepts/codebook#directed-edge-types), importa el orden de los toques. Al tocar un nodo y después otro se crea un vínculo del primer nodo al segundo, y el lienzo dibuja una punta de flecha en el segundo nodo. Al volver a tocar los mismos dos nodos en el mismo orden, el vínculo se elimina. Al tocarlos en el orden inverso, se crea el vínculo en la otra dirección. Cuando hay vínculos en ambas direcciones entre dos nodos, el lienzo dibuja una sola línea con una punta de flecha en cada extremo. Al eliminar una dirección, queda el otro vínculo con su única punta de flecha.

Si el tipo de vínculo tiene [conexiones permitidas](/es/design-protocols/key-concepts/codebook#allowed-connections), la persona participante solo puede empezar un vínculo en un nodo que permitan las reglas, y solo puede terminarlo en un nodo que las reglas permitan para ese inicio. Los demás nodos aparecen atenuados y no se pueden tocar. El selector **Tipo de vínculo que se crea** solo ofrece los tipos de vínculo que pueden conectar al menos un par de los tipos de nodo de la etapa.

Eliges los tipos de vínculo que muestra una pregunta en **Vínculos que se muestran**, en la sección **Vínculos** de la pregunta. En una tarea de conexión, el tipo de vínculo que crea la pregunta aparece marcado ahí y no se puede desmarcar.

</AppOnly>

Con independencia de lo anterior, una pregunta puede **mostrar** uno o varios tipos de vínculo, lo que resulta útil para enseñar los vínculos que la persona participante dibujó en una pregunta anterior mientras trabaja en una tarea nueva. El tipo de vínculo que crea una pregunta siempre se muestra en esa pregunta. Cuando dos nodos están conectados por más de uno de los tipos de vínculo mostrados, solo se dibuja uno de esos vínculos.

![Dos álteres conectados por un vínculo en una etapa «Sociograma»](/assets/img/interface-documentation/sociogram/sociogram-edges.png)

### Resaltar atributos {#highlighting-attributes}

<AppOnly app="current">

En una pregunta **Nominar nodos**, al tocar un nodo, un atributo booleano cambia entre verdadero y falso, y los nodos cuyo valor es verdadero se resaltan. Así puedes recoger un atributo de sí o no (por ejemplo, si cada álter pertenece a un grupo) directamente en el lienzo.

En la sección **Configuración de la nominación** de la pregunta, cada tipo de nodo que muestra la etapa tiene un interruptor. Activa cada tipo que la persona participante pueda nominar, y elige el atributo que registra la nominación en el ajuste **Atributo booleano para** de ese tipo. Debe haber al menos un tipo activado. En una etapa que muestra un solo tipo de nodo, su interruptor ya está activado. Los nodos de un tipo desactivado no se pueden tocar durante esa pregunta. La persona participante aún puede moverlos, salvo que la pregunta desactive **Permitir cambiar la posición de los nodos**.

Una etapa «Sociograma» del esquema 9 ya no resalta nodos en las preguntas de las otras dos tareas. Para mostrar un atributo durante la conversación, usa una etapa [«Narrativa»](/es/design-protocols/interface-documentation/narrative).

</AppOnly>

<AppOnly app="classic">

En lugar de dibujar vínculos, una pregunta puede usar los toques para **alternar un atributo**. Al tocar un nodo, una variable booleana cambia entre verdadero y falso, y los nodos cuyo valor es verdadero se resaltan. Así puedes recoger un atributo de sí o no (por ejemplo, si cada álter pertenece a un grupo o tiene una característica concreta) directamente en el lienzo.

![Álteres resaltados en una etapa «Sociograma» cuando un atributo es verdadero](/assets/img/interface-documentation/sociogram/sociogram-highlight.png)

La creación de vínculos y la alternancia de atributos son los dos comportamientos posibles al tocar un nodo, y cada pregunta usa uno u otro, no los dos. Si necesitas ambas tareas, repártelas en preguntas distintas.

</AppOnly>

<AppOnly app="current">

### Información emergente de los botones de pausa y reanudación {#pause-and-resume-tooltips}

La información emergente de los botones que pausan y reanudan la simulación de la disposición automática forma parte de la [redacción de la entrevista](/es/design-protocols/tutorials/translating-your-protocol#interview-text), compartida con la etapa «Narrativa», así que el editor de etapas no tiene ninguna sección para ella. Se reformula y traduce en la tabla de traducciones, en **Botones**, y un protocolo solo la contiene mientras alguna etapa usa la disposición automática.

</AppOnly>

### Buenas prácticas {#best-practices}

<AppOnly app="classic">

<GoodPractice>

Mantén el mismo atributo de disposición en todas las preguntas de una etapa cuando quieras que quienes participan vayan construyendo una única disposición de su red, de modo que las posiciones que fijen en una pregunta anterior sigan ahí en las posteriores.

</GoodPractice>

</AppOnly>

<AppOnly app="current">

<GoodPractice>

Usa la misma disposición en las etapas «Sociograma», «Compositor de redes» y «Narrativa» posteriores cuando quieras que muestren la colocación de los nodos que ya ha hecho la persona participante.

</GoodPractice>

</AppOnly>

<GoodPractice>

Adapta la redacción de cada pregunta a lo que ocurre al tocar un nodo: pregunta por relaciones en las preguntas de creación de vínculos, y por una característica de cada álter en las preguntas en las que, al tocar un nodo, se activa o desactiva un atributo.

</GoodPractice>

### Qué evitar {#try-to-avoid}

<BadPractice>

Los nodos colocados demasiado cerca pueden taparse entre sí visualmente, o tapar el vínculo que los une. Advierte a quienes participan de que no coloquen unos nodos directamente encima de otros.

</BadPractice>
