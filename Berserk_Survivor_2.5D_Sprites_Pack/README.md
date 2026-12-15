# Berserk Survivor 2.5D - Pacote Completo de Sprites

Pacote organizado de sprites em vista **2.5D Isométrica (3/4)** no estilo Dark Fantasy Medieval (inspirado em *Berserk*), pronto para importação em **Godot 4, Unity, GameMaker, Phaser ou Construct**.

## Estrutura das Pastas

- `00_Sprite_Sheets_Completas/` — As duas folhas completas em alta resolução (`2336x1752`).
- `01_Herois/` — Personagens jogáveis e transformações recortados individualmente com fundo transparente (`RGBA`) + tiras horizontais (`_STRIP_`) alinhadas pela base (pivô *bottom-center* ideal para Y-sorting 2.5D):
  - **Espadachim Negro**: Idle (4f), Andar (6f), Ataque de Espada (5f), Canhão de Braço (3f), Fúria Berserker (4f)
  - **Espadachim Negro (Armadura Berserker)**: Idle Feral, Corrida Feral, Corte Devastador, Fera da Escuridão
  - **Cavaleiro de Ferro** (4f), **Bruxa das Trevas** (4f), **Caçador de Monstros** (4f)
  - **Cavaleiro do Crânio (Skull Knight)** (4 poses), **Inquisidor Fanático** (3 poses), **Esgrimista do Vento** (3 poses)
- `02_Inimigos_e_Bosses/` — Hordas, elites, minibosses e chefes finais com transparência:
  - Zumbi de Guerra (4f), Cão Sarnento/Demônio (4f), Apóstolo Menor/Gárgula (3f), Apóstolo Executor (2f), Apóstolo Titã Boss (2f), Apóstolo Serpente Elite (3f), Apóstolo Centauro (2f), O Conde / Apóstolo Lesma (2f), Apóstolo da Noite Boss Final (2f)
- `03_Armas_e_Evolucoes/` — 5 árvores de evolução estilo Survivor (3 níveis cada = 15 ícones):
  - Espada (`Espada de Ferro -> Matadora de Dragões -> Lâmina do Eclipse`)
  - Besta (`Besta de Mão -> Besta de Repetição -> Balista de Estilhas`)
  - Canhão (`Braço de Canhão -> Canhão Duplo -> Canhão de Fogo Negro`)
  - Foice (`Foice Herege -> Foice de Correntes -> Turbilhão de Almas`)
  - Relíquia (`Amuleto Comum -> Pingente da Marca -> Behelit Desperto`)
- `04_Efeitos_VFX/` — Cortes de sangue (4f), onda de espada, fogo da Marca do Sacrifício, tornado sombrio, bola de fogo e respingo de sangue.
- `05_Itens_Drops_e_Cenario/` — 9 drops/coletáveis (Cristais de EXP, Behelit, Elixir, Braço de Ferro, Capacete, etc.), Baú Amaldiçoado (3 estados), Carrinho de Guerra destrutível (3 estados) e obstáculos de arena (Altar de Sacrifício, Pilar de Ossos, Barricada de Espinhos).
- `06_UI_e_HUD/` — Barra de Vida/EXP, `999 CRITICAL!`, ícone de Sangramento, banner `LEVEL UP!` e ícone Behelit.
- `07_Extras_Survivor_2.5D/` — 4 tiles isométricos de chão (`256x128`), 3 sombras de contato 2.5D e 2 anéis de aura em área (`256x128`).
- `08_Hit_Flash_Branco/` — Versões silhueta branca de todos os heróis e inimigos para efeito de impacto (*hit flash*) ao sofrer dano.

## Dicas de Configuração (2.5D Survivor)
1. **Pivô / Âncora**: Use **Bottom-Center** (centro dos pés) em todos os personagens, inimigos e obstáculos e ative **Y-Sort** na cena para profundidade 2.5D automática.
2. **Animações**: Os arquivos `*_STRIP_*f_WxH.png` já possuem células de largura e altura idênticas alinhadas pelos pés — basta informar o número de colunas (`f`) no `Sprite2D` (Godot) ou `Sprite Editor` (Unity).
3. **Chão Isométrico**: Os tiles em `07_Extras_Survivor_2.5D/` têm proporção 2:1 (`256x128`).
