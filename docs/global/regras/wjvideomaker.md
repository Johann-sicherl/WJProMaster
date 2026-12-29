# Regras — WJVideoMaker

> Parte das regras do WJProMaster. Ler as seções do assunto, pela "Leitura inicial" do núcleo `docs/global/regras.md`.
> Os números das seções são os do conjunto (o que falta aqui está no núcleo ou noutro arquivo de `regras/`).

## 7. Outras faces — WJVideoMaker

- **WJVideoMaker** (05/11/2026): nova face de edição de vídeo e fotos, inspirada funcionalmente num
  editor de vídeo de consumo avançado (nome do produto de referência nunca na UI; predefinições de
  exportação sem nomes de redes sociais). Mídia do Google Drive (seletor do Google, mantendo o escopo
  `drive.file`), pasta do dispositivo, pendrive e galeria. Especificação e roteiro V0–V6 em
  `docs/global/wjvideomaker.md`. Decisões: **todos os arquivos no cofre do WJPDM** (06/11/2026,
  "use a mesma pasta do WJPDM, centralize todos os arquivos lá": projetos, vídeos, fotos, áudios e
  exportações; importar copia para o cofre; vídeo/foto/áudio entra como **arquivo de mídia**: uma
  cópia só por lugar, sem versões nem duplicata no banco do aparelho), **1080p** no tablet (4K só no computador), exportação no cofre **sem versões**, extensão
  `.wjvid`, pasta "Vídeos". V0 (teste do aparelho, `video/aparelho/`) entregue e medido no TCL: até 1080p por hardware,
  2 vídeos 1080p simultâneos, 4K com proxy, exportação MP4 H.264 + AAC (≈ 1,4 min por minuto).
  **08/11/2026 (Johann): "apenas um editor de vídeo"** — cortar, reduzir o tempo, acelerar e reduzir o
  vídeo, juntar vídeo com imagem, texto sobre imagens e vídeos; **os arquivos vêm do próprio aparelho
  ou do WJPDM** (nada de analisar pastas; o seletor do Google Drive foi dispensado). **V1 entregue**
  (editor em `video/`): importar do aparelho/WJPDM, pista magnética de vídeos e fotos + pista de textos,
  dividir/aparar/mover/excluir, velocidade 0,1×–10× e "duração na linha do tempo", texto arrastável no
  vídeo, exportar MP4 (resolução, qualidade ou tamanho máximo) para o aparelho, Compartilhar ou o
  WJPDM (reexportar com o mesmo nome substitui, sem versões), projeto `.wjvid` no cofre.
