---
title: Censo de fuerza de vínculos
navOrder: 19
translatedFrom: 2ab2e137259babaab9aceafa3fb816e21df4a93f
---

<InterfaceSummary type="TieStrengthCensus">

<InterfaceMeta type="Intérprete de nombres" creates="Vínculos con un peso almacenado en una variable ordinal" usesprompts="true">

</InterfaceMeta>

</InterfaceSummary>

La interfaz «Censo de fuerza de vínculos» es similar a la interfaz [«Censo de díadas»](../interface-documentation/dyad-census) en cuanto a la experiencia de uso, pero tiene la ventaja añadida de asignar un valor de una variable ordinal a cada vínculo que se crea.

Para cada par de álteres (cada persona a la que se nombra durante la entrevista), la persona participante podrá señalar que existe un vínculo indicando la fuerza de ese vínculo. También puede indicar que no existe ningún vínculo entre los dos álteres del par. Al seleccionar una opción, se pasa automáticamente al siguiente par, lo que ofrece una experiencia ágil y con poca carga de respuesta.

Si tu entrevista usa el método del censo de díadas (en lugar de crear los vínculos con la interfaz [«Sociograma»](../interface-documentation/sociogram)) y también te interesa la fuerza del vínculo, plantéate usar esta interfaz para reducir la carga de respuesta de quienes participan.

Para configurar esta interfaz en Architect, primero determinas el tipo de nodo para el que se crearán los vínculos. A continuación, configuras una o varias preguntas, y en cada una se especifica:

- Un tipo de vínculo que se creará
- Un atributo ordinal que recibirá un valor cuando se confirme un vínculo. Este atributo ordinal se creará en el tipo de vínculo que hayas especificado.
- Una etiqueta para la opción que indica que no existe ningún vínculo

<AppOnly app="current">

### Tipos de nodo y tipos de vínculo dirigidos {#node-types-and-directed-edge-types}

En un protocolo del esquema 9, una etapa «Censo de fuerza de vínculos» funciona igual que una etapa [«Censo de díadas»](/es/design-protocols/interface-documentation/dyad-census#node-types-and-allowed-connections) en cuanto a los tipos de nodo, las conexiones permitidas y el texto dinámico. La etapa no tiene un tipo de nodo propio. En su lugar, cada pregunta tiene sus propios tipos de nodo, y una pregunta puede tener más de uno.

Si el tipo de vínculo de una pregunta es [dirigido](/es/design-protocols/key-concepts/codebook#directed-edge-types), se pregunta dos veces por cada par, una por cada dirección, en dos pantallas seguidas y con el mismo texto de la pregunta. Cada dirección es un vínculo distinto, con su propio valor de fuerza. Elegir la opción que indica que no existe ningún vínculo elimina solo el vínculo en la dirección por la que se pregunta.

### Los pares sobre los que trata una pregunta {#the-pairs-that-a-prompt-asks-about}

En Architect, eliges el **Tipo de vínculo** de una pregunta en **Creación de vínculos**. Como en la etapa «Censo de díadas», cada tipo de vínculo indica si es dirigido y si tiene conexiones permitidas, y no se puede elegir un tipo de vínculo que no pueda conectar ningún par de los tipos de nodo de la pregunta. En **Tipos de nodo**, seleccionas los tipos de nodo de los nodos sobre los que trata la pregunta. No se puede seleccionar un tipo de nodo que el tipo de vínculo de la pregunta no pueda conectar, y no se puede guardar una pregunta cuyo tipo de vínculo no pueda conectar ningún par de sus tipos de nodo. Una pregunta nueva empieza con los tipos de nodo de la pregunta anterior.

Debajo de los tipos de vínculo, **Pares sobre los que se pregunta a la persona participante** muestra cada par de tipos de nodo de la pregunta y cuántas preguntas responde la persona participante sobre cada par de nodos de esos tipos. Funciona igual que en la etapa [«Censo de díadas»](/es/design-protocols/interface-documentation/dyad-census#the-pairs-that-a-prompt-asks-about).

</AppOnly>

### Buenas prácticas {#best-practices}

<GoodPractice>

Usa esta interfaz en situaciones en las que ya estés usando una etapa «Censo de díadas» y quieras recoger también datos sobre la fuerza de un vínculo.

</GoodPractice>

### Qué evitar {#try-to-avoid}

<BadPractice>

Evita usar esta interfaz en una entrevista que también use una etapa «Sociograma» para crear vínculos.

</BadPractice>

<BadPractice>

No uses variables ordinales con más de 5 opciones, porque la interfaz quedaría muy recargada.

</BadPractice>
