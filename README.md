# Calculadora de Férias — Departamento Pessoal

Tela única para calcular, programar e conferir férias de colaboradores CLT.
Roda direto no navegador, sem instalação e sem servidor.

## Como abrir

Dê duplo clique em `index.html`. É só isso.

Se o navegador bloquear algo por segurança, sirva a pasta localmente:

```bash
cd ~/Desktop/calculadora_ferias && python3 -m http.server 8080
```

E acesse `http://localhost:8080`.

## O que a tela faz

**Período aquisitivo** — informe a data de início e a tela calcula o fim do
aquisitivo e a data-limite do período concessivo (art. 134). Faltas
injustificadas reduzem os dias de direito pela tabela do art. 130.

**Programação do gozo** — até 3 períodos, com validação do fracionamento
(um período com 14 dias ou mais, os demais com 5 dias ou mais, art. 134 §1º).
O calendário marca repousos, feriados nacionais (inclusive os móveis, calculados
pela Páscoa) e os dias em que é vedado iniciar as férias (art. 134 §3º).
Clique num dia para definir o início do período selecionado.

**Venda de dias (abono pecuniário)** — marque o acordo e informe quantos dias
o colaborador vendeu (a tela limita a 1/3 do direito), a origem do acordo
(requerimento do empregado ou acordo coletivo) e a data do requerimento, que
precisa ser feito até 15 dias antes do fim do período aquisitivo.

O ponto que muda a operação é **quando** ele trabalha os dias vendidos:

- **Depois do gozo** — sai 20 dias de férias, volta ao trabalho e cumpre os
  10 dias vendidos em seguida.
- **Antes do gozo** — trabalha os 10 dias vendidos primeiro e só então inicia
  os 20 dias de férias.

Os dois arranjos mudam a data de retorno, o prazo de pagamento (art. 145 conta
a partir do início do período, que no arranjo "antes" é o primeiro dia vendido)
e o intervalo que o calendário pinta. A sequência aparece escrita embaixo do
bloco e os dias vendidos ficam hachurados no calendário — são dias corridos
convertidos em dinheiro, não afastamento: não lance como férias no ponto.

**Verificações de calendário** — abaixo do calendário, cada data relevante do
cálculo é analisada e classificada em um de quatro regimes:

| Selo | O que significa |
|---|---|
| `Vedado por lei` | A CLT proíbe. Não se afasta por acordo nem por pedido do colaborador. |
| `Permitido por lei` | Regular. Inclui os casos em que a lei simplesmente é silente. |
| `Exige providência` | Legal, mas o prazo cai em dia não útil e precisa ser antecipado. |
| `Definido por acordo` | Sem regra na CLT — decide o acordo individual, a convenção coletiva ou a política interna. |

As datas analisadas são o limite do aviso, o limite de pagamento, a véspera do
início, o início de cada período, os feriados que caem dentro do gozo, o retorno
ao trabalho e a posição dos dias vendidos. Cada item traz o dia da semana, a
natureza do dia e o artigo aplicável.

Dois pontos que costumam gerar dúvida e que a tela responde direto:

- **Retorno caindo em domingo é permitido.** A vedação do art. 134, §3º alcança
  só o *início* das férias; sobre o encerramento a CLT é silente. O retorno
  formal é o dia seguinte ao fim do gozo e a reassunção efetiva é no próximo dia
  de trabalho — lance repouso no ponto, nunca falta. Exigir retorno em dia útil
  é restrição de acordo coletivo ou política interna, não de lei.
- **A posição dos dias vendidos não é matéria de lei.** O art. 143 trata da
  conversão em dinheiro, mas não diz onde esses dias ficam no calendário. Pôr
  antes ou depois do gozo é decisão de acordo — registre a opção no aviso de
  férias.

**Remuneração** — salário base, médias de horas extras, adicional noturno,
comissões e adicionais fixos. O reflexo do DSR sobre as variáveis
(Súmula 172 do TST) entra na base de cálculo.

**Recibo** — proventos e descontos com código de verba, no formato de holerite.
O carimbo muda conforme o caso: `Conferido`, `Com abono`, `Pendente` ou
`Em dobro`.

**Conferência legal** — erros, pontos de atenção e notas técnicas, com o artigo
correspondente.

**Registro** — cada cálculo pode ser salvo, reaberto, duplicado ou excluído.
Fica no `localStorage` deste navegador. Exporta CSV e imprime o recibo
(a impressão sai só com o recibo).

## Regras aplicadas

| Tema | Base legal |
|---|---|
| Dias de direito por faltas | CLT art. 130 |
| Perda do direito por afastamento > 6 meses | CLT art. 133, IV |
| Fracionamento em até 3 períodos | CLT art. 134, §1º |
| Vedação de início antes de repouso/feriado | CLT art. 134, §3º |
| Aviso de férias com 30 dias | CLT art. 135 |
| Pagamento em dobro fora do período concessivo | CLT art. 137 |
| Abono pecuniário de até 1/3 | CLT art. 143 |
| Requerimento do abono até 15 dias antes do fim do aquisitivo | CLT art. 143, §1º |
| Abono em férias coletivas depende de acordo coletivo | CLT art. 143, §2º |
| Pagamento até 2 dias antes do início | CLT art. 145 |
| Terço constitucional | CF art. 7º, XVII |
| Terço na base do INSS | STF, Tema 985 |
| Abono pecuniário sem INSS e sem IRRF | Lei 8.212/91 art. 28 §9º "e" 6; Súmula 386 STJ |
| DSR sobre variáveis | Súmula 172 do TST |
| Adiantamento da 1ª parcela do 13º | Lei 4.749/65 |

A tela também avisa quando o dia seguinte ao fim do gozo cai em repouso ou
feriado, indicando a data em que o colaborador reassume de fato.

A parcela paga em dobro é indenizatória: fica fora da base de INSS e de IRRF.
O IRRF é apurado pelos dois modelos — deduções legais e desconto simplificado —
e a tela usa o que resultar em menor imposto.

## Tabelas de INSS e IRRF

As faixas vêm pré-carregadas com a competência 2026 (Portaria Interministerial
MPS/MF nº 13/2026 para o INSS) e são **editáveis na tela**, no bloco *Tabelas
vigentes*. Confira a vigência antes de fechar a folha: a alteração fica salva
neste navegador e vale para todos os cálculos.

**Lei 15.270/2025 — redutor de IRRF, em vigor desde 01/01/2026.** Depois de
apurado o imposto pela tabela progressiva, a tela aplica automaticamente:

- rendimento bruto até R$ 5.000,00 → IRRF zerado;
- de R$ 5.000,01 a R$ 7.350,00 → redução de `R$ 978,62 − (0,133145 × rendimento bruto)`;
- acima de R$ 7.350,00 → tabela tradicional, sem redução.

O teste e a fórmula usam o rendimento **bruto** sujeito à incidência mensal
(antes do INSS), como nos exemplos oficiais da Receita Federal. A lei cobre
expressamente salário e 13º; sobre **férias gozadas** ela se aplica pela mesma
lógica, por serem tributadas na mesma tabela progressiva mensal, mas não há
exemplo oficial específico para esse caso — a tela avisa isso toda vez que a
redução é aplicada, e vale confirmar com o contador. Não se confunde com a
isenção de férias **indenizadas** em rescisão, que já existia antes desta lei
por natureza indenizatória (Súmula 125 do TST) e este cálculo não cobre.

## Parecer da IA

Clique em **Chave da IA**, informe endpoint, modelo e chave.

- Endpoint padrão: `https://api.openai.com/v1`
- Modelo: use o identificador exato que o seu provedor espera

A tela chama `POST {endpoint}/chat/completions` no formato OpenAI, mandando o
resultado do cálculo e os alertas para uma análise de conferência, riscos
trabalhistas e próximos passos.

A chave fica no `localStorage` deste navegador e é enviada apenas para o
endpoint que você configurou. Como a chamada parte do navegador, qualquer pessoa
com acesso a esta máquina consegue lê-la — use uma chave restrita a este uso, não
a chave principal da empresa.

## Arquivos

```
index.html          estrutura da tela
assets/styles.css   estilo
assets/calc.js      regras de cálculo e validação (sem DOM)
assets/app.js       estado, calendário, registro e integração com a IA
```

## Limites

O cálculo cobre férias individuais. Não trata férias coletivas, rescisão
(férias proporcionais e indenizadas na saída), avos por mês trabalhado em
período aquisitivo incompleto, nem convenção coletiva com regra própria.
Confira sempre a CCT da categoria antes de fechar a folha.
