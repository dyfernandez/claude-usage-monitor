# usage-monitor

Mod para o Claude Code (hooks de função) que mostra, acima do prompt, duas barras com o uso da sessão (5 horas) e da semana (7 dias) e quando cada uma renova.

```
Sessão ██████░░░░░░░░░░░░░░ 30% · renova 07/12, 18:00
Semana ███░░░░░░░░░░░░░░░░░ 15% · renova 12/12, 09:00
```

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

## Como funciona

- Lê `rateLimits` de `$.session.usage()` ao iniciar a sessão e sempre que o evento `session.measure` avisa que mudou.
- Desenha as linhas no `AbovePrompt`, só para os tipos `five_hour` e `seven_day`.
- Não faz chamadas de rede e não grava nada em disco.
- Os textos ("Sessão", "Semana", "renova") e o formato da data estão em português do Brasil, no arquivo `hooks/register.tsx`.

## Licença

MIT, veja [LICENSE](LICENSE).
