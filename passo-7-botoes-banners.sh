#!/usr/bin/env bash
# Passo 7: banners de topo e botões principais das páginas de módulo passam a azul;
# remove a classe inexistente "font-montserrat" (a fonte já vem do <body>).
# NÃO mexe em components/sidebar/ (cor do menu lateral intacta).
# Uso: na raiz do projeto ->  bash passo-7-botoes-banners.sh
set -e
FILES=$(grep -rlE "(^|[^-])font-montserrat|rounded-2xl bg-\[#3A4256\]|rounded bg-\[#3A4256\] px-4|hover:bg-\[#5F5E73\]" app components --include=*.tsx | grep -v "components/sidebar/" | grep -v "^app/layout.tsx$" || true)
for f in $FILES; do
  sed -i \
    -E -e 's/(^|[^-])font-montserrat/\1font-sans/g' \
    -e 's/rounded-2xl bg-\[#3A4256\]/rounded-[20px] bg-primary/g' \
    -e 's/rounded bg-\[#3A4256\] px-4/rounded-lg bg-primary px-4/g' \
    -e 's/hover:bg-\[#272D3B\]/hover:bg-brand-hover/g' \
    -e 's/hover:bg-\[#5F5E73\]/hover:bg-brand-hover/g' "$f"
done
echo "Concluído: $(echo "$FILES" | wc -w) ficheiros atualizados."
