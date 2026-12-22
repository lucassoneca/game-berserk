# Berserk 2.5D: protótipo web

Primeira versão do jogo, feita em TypeScript e Canvas 2D, sem motor pronto. **A versão atual está em [Godot-berserk-game](https://github.com/lucassoneca/Godot-berserk-game).**

![Guts no Vale de Godo](docs/jogo.jpg)

> Projeto de fã, não oficial e sem fins comerciais. *Berserk* é obra de Kentaro Miura e pertence aos seus detentores de direitos. A arte foi gerada com apoio de IA.

## O que foi construído do zero

- Câmera, entrada por teclado, mouse e toque, e carregamento de sprites (`src/engine`)
- Iluminação dinâmica e partículas em Canvas 2D
- Efeitos sonoros sintetizados com Web Audio
- Inventário, comércio com NPCs, mapa e progresso salvo no navegador

## Rodando

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # checagem de tipos + build
```
