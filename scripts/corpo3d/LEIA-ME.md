# Corpo 3D do app

Gera os arquivos de `public/corpo/` usados por `public/corpo3d.js`.

- Malha: MakeHuman / MPFB2, domínio público (CC0). Vem no pacote Python `anny` (pasta `anny/data/mpfb2`).
- Dependências: `pip install bpy numpy scipy pillow` e `pip download --no-deps anny` (descompactar).
- Ordem, com `MPFB=/caminho/anny/data/mpfb2`: `tex.py` (músculos e relevo) → `ao.py M` e `ao.py F` (sombras, no Blender) → `export.py`.
- Copiar `corpo.bin`, `corpo-*.jpg` e `corpo-musculos.png` para `public/corpo/` e subir o número `V` em `corpo3d.js`.
