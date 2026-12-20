---
title: Etiquetado de nodos
navOrder: 13
translatedFrom: c49905a76c2f13f4a4315910fba84816d83f5e37
---

## La Etiqueta {#the-label}

Cada nodo se muestra con una etiqueta: en el propio nodo, en las listas de nodos, en un contenedor (cada una de las zonas a las que se arrastran los nodos para clasificarlos), en las tarjetas de una lista predefinida (una lista que se importa como archivo de datos) y en cualquier lugar donde la redacción de una etapa muestre la **Etiqueta** del nodo (consulta [Texto dinámico (piped text)](/es/design-protocols/key-concepts/piped-text)). La etiqueta la determina el tipo de nodo. Cada tipo de nodo tiene un [atributo dinámico](/es/design-protocols/key-concepts/piped-text#dynamic-attributes) llamado **Etiqueta**, que se calcula para cada nodo de ese tipo y se muestra como la etiqueta de ese nodo durante la entrevista.

Un tipo de nodo recibe su Etiqueta al crearse, y un protocolo migrado desde el esquema 8 recibe una para cada uno de sus tipos de nodo. La Etiqueta no se puede eliminar ni renombrar.

## La etiqueta predeterminada {#the-default-label}

Un tipo de nodo nuevo usa la etiqueta predeterminada. No necesita configuración y nunca hay que actualizarla. La etiqueta predeterminada muestra:

1. el nombre del nodo, si lo tiene. Es la respuesta al primero de los atributos de tipo Texto del nodo que tenga respuesta y cuyo nombre contenga «name». No se distingue entre mayúsculas y minúsculas. Primero se prueba un atributo llamado solo «name» y después los demás, en el orden del [libro de códigos](/es/design-protocols/key-concepts/codebook). Por ejemplo, un tipo de nodo con un atributo llamado `name`, `first_name` o `alter_name` muestra su respuesta;
2. si no, la respuesta a un atributo de tipo Texto cuyo nombre contenga «label», que se busca de la misma manera;
3. si no, «Nodo» seguido del número del nodo, como «Nodo 3». El número es la posición del nodo entre los nodos de su tipo, en el orden en que se añadieron. Cuando se elimina un nodo, los nodos que se añadieron después de él se vuelven a numerar. Una tarjeta de una lista predefinida que todavía no se ha añadido se numera según su posición en la lista.

La etiqueta predeterminada se construye con dos [funciones](/es/design-protocols/key-concepts/piped-text#functions), **Buscar atributo** y **Número de nodo**, y con [lógica en línea](/es/design-protocols/key-concepts/piped-text#inline-logic). No hace referencia a ningún atributo concreto, así que no tiene que cambiar cuando creas, renombras o eliminas atributos. Un tipo de nodo sin atributos muestra «Nodo 1», «Nodo 2», etc., y muestra nombres en cuanto tiene un atributo como `name`. Renombrar un atributo puede cambiar lo que encuentra la etiqueta predeterminada.

Solo se buscan los atributos de tipo Texto. Para etiquetar los nodos con un número u otro tipo de respuesta, [cambia la Etiqueta](#changing-the-label).

Si el atributo que encuentra la etiqueta predeterminada está [cifrado](/es/design-protocols/key-concepts/variables#encrypted-variables), el nodo muestra su respuesta una vez que la persona participante ha introducido su frase de contraseña, igual que en cualquier otra parte de la entrevista.

### La etiqueta predeterminada en otros idiomas {#the-default-label-in-other-languages}

La palabra «Nodo» de la etiqueta predeterminada forma parte de la redacción que aporta Network Canvas. Durante la entrevista, esta palabra se muestra en el idioma de la persona participante si Network Canvas incluye redacción integrada para ese idioma. Para cualquier otro idioma, traduce la redacción de la etiqueta predeterminada en la [tabla de traducciones](/es/design-protocols/tutorials/translating-your-protocol#interview-text), donde figura como el mensaje **Etiqueta predeterminada de los nodos**, entre los mensajes de la redacción de la entrevista. Un cambio en ese mensaje se aplica a todos los tipos de nodo que usan la etiqueta predeterminada. Mientras esa redacción no esté traducida, las personas participantes que usan ese idioma ven la palabra en otro de los idiomas del protocolo. Consulta [Palabras que aporta Network Canvas](/es/design-protocols/tutorials/translating-your-protocol#words-network-canvas-supplies).

## Cambiar la Etiqueta {#changing-the-label}

La mayoría de los protocolos no necesitan cambiar la Etiqueta, porque la etiqueta predeterminada ya muestra el nombre de cada nodo. Cámbiala cuando los nodos deban etiquetarse con otra cosa, como un apodo, o con una combinación de atributos.

1. En Architect, abre el **Libro de códigos** y edita el tipo de nodo. También puedes hacerlo desde una etapa, al crear un tipo de nodo o al editar el que usa la etapa.
2. Busca la sección **Etiqueta personalizada**. Mientras el tipo de nodo usa la etiqueta predeterminada, la sección está desactivada y su descripción indica lo que muestra la etiqueta predeterminada. Activa la sección.
3. Edita la etiqueta en el editor. Mientras el tipo de nodo usa la etiqueta predeterminada, el editor muestra la redacción de la etiqueta predeterminada. Activar la sección no cambia la Etiqueta: tu primer cambio en el editor convierte esa redacción en la etiqueta propia del tipo de nodo.
4. Guarda el tipo de nodo.

La Etiqueta es una sola línea de texto. Puedes escribir palabras y emojis, poner palabras en negrita o en cursiva, y usar la barra de herramientas del editor para insertar:

- **atributos** del nodo, **atributos dinámicos** del tipo de nodo y **funciones**, con el botón **Atributo** o escribiendo `{`;
- **lógica en línea**, que se inserta con el botón **Lógica** y muestra una redacción distinta en cada caso.

Funcionan igual que en la redacción de una etapa (consulta [Texto dinámico](/es/design-protocols/key-concepts/piped-text)), con una diferencia: una Etiqueta puede mostrar un atributo cifrado, que el nodo muestra una vez que la persona participante ha introducido su frase de contraseña. Los demás atributos dinámicos del tipo de nodo pueden mostrar los atributos cifrados de ese tipo de nodo de la misma manera.

Cuando abres un tipo de nodo que tiene su propia etiqueta, su sección **Etiqueta personalizada** ya está activada.

### Ejemplos {#examples}

- **Etiquetar los nodos con su apodo.** Borra la redacción de la etiqueta predeterminada e inserta el atributo `nickname` del nodo.
- **Añadir un emoji para cada respuesta.** Inserta **Primeras letras** del atributo `name`, con **Cuántas letras** fijado en 1, y después añade lógica en línea con **Redacción distinta para cada respuesta**, basada en un atributo categórico, y escribe un emoji en cada versión.
- **Señalar a la persona mejor conectada en un sociograma.** Después de la redacción de la etiqueta predeterminada, añade lógica en línea con **Si … en caso contrario**, cuya regla sea que el número de vínculos de tipo «conoce» es el más alto entre los nodos de su tipo. Escribe un emoji de estrella en la primera versión de la lógica y deja vacía la versión **En caso contrario**. A medida que la persona participante dibuja vínculos, la estrella pasa al nodo que tenga más vínculos de ese tipo.

### Reglas en una Etiqueta {#rules-in-a-label}

Las reglas de la lógica en línea de una Etiqueta tratan sobre el nodo en el que está la etiqueta. Una regla puede comprobar:

- un atributo del nodo, por ejemplo si su edad es de al menos 18;
- si el nodo tiene un vínculo de un tipo determinado, o un atributo de uno de sus vínculos;
- el número de vínculos que tiene el nodo, de un tipo o de cualquier tipo. El número puede compararse con un número que indiques o con los demás nodos del mismo tipo, mediante **Es el más alto entre los nodos de su tipo** y **Es el más bajo entre los nodos de su tipo**. Los nodos que empatan en el número más alto, o en el más bajo, cumplen todos la regla. Ningún nodo la cumple cuando todos los nodos del tipo tienen el mismo número de vínculos;
- el resultado de una función, por ejemplo si **Buscar atributo** tiene una respuesta.

Ni una Etiqueta ni ningún otro atributo dinámico pueden usar una regla que dependa de si el nodo es la persona participante. Solo el formulario de persona de una etapa [«Genealogía familiar»](/es/design-protocols/interface-documentation/family-pedigree) sabe si un nodo es la persona participante, y esa etapa etiqueta por sí misma el nodo de la persona participante como «Tú». También guarda «Tú» como nombre de la persona participante, en el atributo que usa la etapa para los nombres, salvo que la persona participante ya tenga un nombre.

Una regla no puede comprobar la propia Etiqueta ni otro atributo dinámico, porque sus valores son redacción en el idioma de la persona participante. En su lugar, comprueba los atributos y las funciones con los que se construyen.

### Editar la Etiqueta desde una etapa {#editing-the-label-from-a-stage}

En la redacción de una etapa, la Etiqueta de un nodo es una píldora, como **Etiqueta** o **Primer nodo: Etiqueta**. Selecciona la píldora para editar la Etiqueta del tipo de nodo. Los ajustes indican que es la etiqueta de todos los nodos de ese tipo y que los cambios se aplican en todos los lugares donde se etiqueta un nodo de ese tipo. Tus cambios se guardan en el libro de códigos al guardar la etapa.

En una etapa [«Formulario de vínculos por álter»](/es/design-protocols/interface-documentation/per-alter-edge-form), los dos nodos que une un vínculo pueden ser de cualquier tipo de nodo. Por eso, cuando seleccionas **Primer nodo: Etiqueta** o **Segundo nodo: Etiqueta**, Architect pregunta primero **¿De qué tipo de nodo quieres editar la etiqueta?** La lista muestra los tipos de nodo cuyos nodos están unidos, en alguna etapa del protocolo, por vínculos del tipo por el que pregunta el formulario. Si ninguna etapa une nodos con vínculos de ese tipo, la lista muestra todos los tipos de nodo.

### Volver a usar la etiqueta predeterminada {#using-the-default-label-again}

Desactiva la sección **Etiqueta personalizada** para sustituir la etiqueta propia del tipo de nodo por la etiqueta predeterminada, en todos los idiomas. Architect te pide que lo confirmes antes de hacerlo. Si cancelas, la sección sigue activada y el tipo de nodo conserva su propia etiqueta. Los ajustes de una píldora de Etiqueta en la redacción de una etapa tienen un botón **Usar la etiqueta predeterminada**, que hace lo mismo.

## Una Etiqueta en blanco {#a-label-that-is-blank}

Si la Etiqueta de un nodo queda en blanco, el nodo no muestra ninguna etiqueta. Por ejemplo, una Etiqueta que solo muestra el atributo `nickname` queda en blanco en un nodo cuyo apodo nunca se indicó. Para evitarlo, añade lógica en línea con **Si … en caso contrario** y la regla de que `nickname` **existe**, muestra el apodo en su primera versión y muestra otra cosa en **En caso contrario**, como la palabra «Persona» seguida de la función **Número de nodo**.

## Cómo ven la Etiqueta las personas participantes {#how-participants-see-the-label}

Las personas participantes solo ven la etiqueta terminada. Se muestra en cualquier lugar donde se dibuje el nodo, en las listas de nodos, en las sugerencias de una búsqueda, en las tarjetas de una lista predefinida, en los anuncios de un lector de pantalla y en cualquier lugar donde la redacción de una etapa muestre la Etiqueta del nodo. La etiqueta se vuelve a calcular cada vez que cambian los atributos o los vínculos que lee, de modo que se mantiene al día durante la entrevista.

Una etapa [«Genealogía familiar»](/es/design-protocols/interface-documentation/family-pedigree) dibuja sus propias etiquetas en su árbol genealógico. Los nombres que la etapa guarda para los familiares a los que la persona participante no da nombre se muestran en la Etiqueta igual que cualquier otro nombre.

La Etiqueta solo cambia lo que se muestra. No se guarda con el nodo y no forma parte de los datos exportados: los atributos del nodo se exportan como de costumbre. La única excepción es la exportación [GraphML](/es/analyze-data/data-export#graphml-format), que escribe la Etiqueta de cada nodo, en el idioma predeterminado del protocolo, como la etiqueta del nodo. Una Etiqueta que muestra un atributo cifrado se escribe como «Encrypted». Una Etiqueta que muestra **Fecha de hoy** muestra la fecha en que terminó la entrevista, en UTC, y no la fecha de la exportación.

## Traducir la Etiqueta {#translating-the-label}

La etiqueta propia de un tipo de nodo es una cadena traducible, y se traduce en la [tabla de traducciones](/es/design-protocols/tutorials/translating-your-protocol#the-translation-table) como cualquier otra. Tiene una fila, llamada **Etiqueta**, en el grupo de filas de su tipo de nodo. Las reglas de su lógica en línea son las mismas en todos los idiomas, pero cada idioma tiene su propia lógica, de modo que una traducción puede añadir o quitar casos allí donde su gramática lo requiera. Consulta [Traducir cadenas que muestran valores](/es/design-protocols/key-concepts/piped-text#translating-strings-that-show-values).

La etiqueta predeterminada no se guarda en el tipo de nodo, así que no tiene fila propia. Su redacción es el mensaje **Etiqueta predeterminada de los nodos** de la redacción de la entrevista (consulta [La etiqueta predeterminada en otros idiomas](#the-default-label-in-other-languages)).

## Etiquetar nodos a partir de datos de listas predefinidas {#labeling-nodes-from-roster-data}

Un nodo creado a partir de una lista predefinida o de otro archivo de datos solo tiene los atributos a los que se asignan las columnas del archivo (consulta [Asignar las columnas de un archivo de datos](/es/design-protocols/tutorials/working-with-rosters#mapping-the-columns-of-a-data-file)). Para que la etiqueta predeterminada muestre nombres, asigna la columna que contiene el nombre de cada entrada a un atributo de tipo Texto cuyo nombre contenga «name», como `name`. Una columna cuyo encabezado es el nombre de un atributo se asigna a ese atributo automáticamente.

Consulta también: [trabajar con recursos](/es/design-protocols/key-concepts/resources#network).

## Protocolos que usaban un script de etiquetado de nodos {#protocols-that-used-a-node-label-worker}

Los protocolos creados para versiones anteriores de Interviewer podían etiquetar los nodos con un script, `nodeLabelWorker.js`, colocado dentro del archivo del protocolo. Ni las versiones actuales de Interviewer ni Fresco ejecutan scripts. En su lugar, cambia la Etiqueta del tipo de nodo.
