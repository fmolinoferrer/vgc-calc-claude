# VGC Calc para Claude

[English](README.md)

Pregúntale a Claude tus cálculos de Pokémon Champions / VGC con tus palabras y recibe los números reales:

> ¿Mi Heatran Bold 31 HP / 5 Def aguanta un Wave Crash con Choice Band de Basculegion Adamant detrás de Aurora Veil?

> ¿Qué velocidad tiene Sneasler Jolly a −1 con Tailwind?

> ¿Cuánto HP necesita mi Rillaboom con Life Orb para aguantar siempre el Dire Claw de Sneasler con Grassy Seed?

Claude responde con rangos de daño, la probabilidad de KO (incluido el daño de final de turno), tablas de velocidad y la
mínima bulk que necesita un spread. Los resultados se leen como en la calc de Showdown, desde el lado del atacante:
`169-201 (85.7 - 102%) -- 12.5% chance to OHKO` (12,5% de probabilidad de OHKO), "guaranteed OHKO" (OHKO garantizado),
"guaranteed 2HKO", con las tiradas exactas sobre 16. Usa la **calculadora de daño de Smogon** (la de la calc de Showdown) en modo Pokémon
Champions: nivel 50, puntos de estadística 0–32, dobles por defecto.

**Siempre al día.** Smogon agrega los formatos nuevos en GitHub semanas antes de publicarlos en npm. Este proyecto
compila la calculadora directamente desde [smogon/damage-calc](https://github.com/smogon/damage-calc) todos los días.
Cuando hay un cambio y todas las respuestas conocidas siguen dando bien, publica una versión nueva solo.

## Instalación

Necesitas [Node.js](https://nodejs.org) 20 o más nuevo.

### Claude Code (terminal, o la pestaña Code de la app de escritorio de Claude)

```
/plugin marketplace add fmolinoferrer/vgc-calc-claude
/plugin install vgc-calc@vgc-calc-claude
```

Eso instala la calculadora y las instrucciones que Claude sigue para usarla. `/plugin marketplace update` trae las
versiones nuevas.

### App de escritorio de Claude (chat)

Abre **Settings → Developer → Edit Config** y agrega el servidor a `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "vgc-calc": { "command": "npx", "args": ["-y", "vgc-calc-claude@latest"] }
  }
}
```

Reinicia Claude. `@latest` descarga la versión más nueva cada vez que Claude arranca.

Opcional: para que responda con el mismo estilo que en Claude Code, comprime la carpeta `skills/vgc-calc` y agrégala en
**Settings → Capabilities → Skills**.

## Qué puede hacer Claude con esto

| Herramienta | Qué responde |
|---|---|
| `damage` | Daño de un movimiento: rango, % de HP, las 16 tiradas y la probabilidad de KO como la da la calc de Showdown ("12.5% chance to OHKO (2/16 rolls)", "guaranteed OHKO"). Clima, campo, Aurora Veil / pantallas, Helping Hand, Intimidate (`boosts`), críticos, movimientos multigolpe. |
| `speed` | Velocidad a −1 / 0 / +1 / +2 (o los niveles que pidas), con y sin Tailwind, incluyendo Choice Scarf, parálisis y habilidades de clima. Compara contra otras velocidades. |
| `min_bulk` | Los puntos de HP / Def / SpD más baratos para aguantar una lista de ataques (garantizado, o permitiendo algunas tiradas de KO). |
| `lookup` | Tipos, estadísticas base, habilidades y formas Mega de un Pokémon, o un movimiento, objeto o habilidad, como están en Champions. |
| `about` | Qué commit de la calculadora de Smogon está corriendo. |

Los sets se pueden escribir o pegar: texto de Showdown / PokéPaste, un equipo entero, EVs antiguos (se convierten a
puntos de estadística). Una Megapiedra da la forma Mega. Lo que no esté en los datos de Champions (un objeto mal
escrito, por ejemplo) se avisa, nunca se ignora en silencio.

## Licencia

MIT. Sin relación con Nintendo, The Pokémon Company, Smogon ni Anthropic. Los detalles técnicos y de mantenimiento están
en el [README en inglés](README.md).
