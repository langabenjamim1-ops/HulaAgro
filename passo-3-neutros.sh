#!/usr/bin/env bash
# Passo 3 (opcional): troca cinzas/bordas antigos pelos neutros azulados do kit.
# NÃO mexe em components/sidebar/ (a cor do menu lateral fica igual).
# Uso: na raiz do projeto ->  bash passo-3-neutros.sh
set -e
FILES=$(grep -rlE "#(3F3E4D|515062|7D8B89|7D8987|98A5A2|98ABA9|E2E8E6|E4EAE8|D6DEDC|DCE5E2|EEF2F1|F9F9F9|F7F8F7)" app components --include=*.tsx --include=*.ts | grep -v "components/sidebar/" || true)
for f in $FILES; do
  sed -i -E \
    -e 's/#3F3E4D/#272D3B/gI' -e 's/#515062/#3A4256/gI' \
    -e 's/#7D8B89/#6B7488/gI' -e 's/#7D8987/#6B7488/gI' \
    -e 's/#98A5A2/#9AA4BA/gI' -e 's/#98ABA9/#9AA4BA/gI' \
    -e 's/#E2E8E6/#E3E9F5/gI' -e 's/#E4EAE8/#E3E9F5/gI' \
    -e 's/#D6DEDC/#D5DDEE/gI' -e 's/#DCE5E2/#D5DDEE/gI' \
    -e 's/#EEF2F1/#EDF1FB/gI' -e 's/#F9F9F9/#F4F7FE/gI' -e 's/#F7F8F7/#F4F7FE/gI' "$f"
done
echo "Concluído: $(echo "$FILES" | wc -w) ficheiros atualizados."
