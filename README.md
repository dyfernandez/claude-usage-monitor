# usage-monitor

Mod para o Claude Code (hooks de função) que mostra, acima do prompt, duas barras com o uso da sessão (5 horas) e da semana (7 dias), quanto falta para cada uma renovar e se você está gastando mais rápido do que o ritmo uniforme.

```
  Sessão  ▓▓▓▓▒▒░░░░░░│░░░░░░░░  30%  renova em 3h 12m
⚠ Semana  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▒░  91%  renova em 2d 3h  ↑ acima do ritmo
```

(No terminal, as barras são imagens com cantos redondos e pontilhado; o desenho acima é só ilustrativo.)

Projeto da comunidade, **não afiliado nem endossado pela Anthropic**. Claude e Claude Code são marcas de seus respectivos donos. Este mod só funciona com o Claude Code instalado e usa a API de mods dele, que é de acesso antecipado e pode mudar entre versões.

## Instalar

```bash
git clone https://github.com/dyfernandez/claude-usage-monitor.git ~/.claude/dev-mods/usage-monitor
```

Depois, em `~/.claude/settings.json`, acrescente o caminho em `env.CLAUDE_CODE_PLUGIN_DIRS` (separado por `:` se já houver outros) e reinicie o Claude Code:

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "/home/SEU_USUARIO/.claude/dev-mods/usage-monitor"
  }
}
```

Para só testar sem mexer nas configurações: `claude --plugin-dir ~/.claude/dev-mods/usage-monitor`.

Validar o código: `claude plugin validate ~/.claude/dev-mods/usage-monitor` (inclui a checagem de tipos; a pasta `.claude-plugin/types/` é recriada pelo próprio Claude Code).

## O que ele mostra

- **Barra por janela**, uma linha para a sessão e outra para a semana. Em terminais com imagens (kitty, Ghostty) ela é desenhada em pixels; nos demais, vira uma barra de texto.
- **Cor pelo nível de uso:** verde até 60%, amarelo até 85%, vermelho acima.
- **Tempo restante** até a renovação ("4d 18h", "3h 12m", "25m"), atualizado a cada 30 segundos.
- **Ritmo:** um risco claro na barra marca onde o uso estaria se fosse uniforme até a renovação. Se você passar 10 pontos dele, aparece `↑ acima do ritmo`.
- **Aviso de 90%:** o nome ganha um `⚠` e aparece uma caixinha no terminal, uma vez por janela de renovação. Nenhuma notificação sai do terminal.

## Como funciona

- Lê `rateLimits` de `$.session.usage()` ao iniciar a sessão e sempre que o evento `session.measure` avisa que mudou.
- Desenha as linhas no `AbovePrompt`, só para os tipos `five_hour` e `seven_day`.
- O aviso de 90% usa `$.ui.toast` e guarda no `$.store` de qual renovação já avisou, para não repetir a cada reinício.
- Não faz chamadas de rede. O único dado gravado é esse registro do aviso, no armazenamento do próprio Claude Code.
- Os textos ("Sessão", "Semana", "renova") e o formato da data estão em português do Brasil, no arquivo `hooks/register.tsx`.

## Licença

MIT, veja [LICENSE](LICENSE).
