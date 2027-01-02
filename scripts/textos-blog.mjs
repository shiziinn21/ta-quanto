// Artigos do blog. Marcação: "## subtítulo", "- item", [texto](/link), {{tabela}}.
export const BLOG = [
{ slug:"produtos-que-mais-subiram", titulo:"Os produtos que mais subiram de preço desde 2015", resumo:"Um ranking de 19 itens do dia a dia, comparados com a inflação, com a conta aberta.", relacionado:[["/historia-do-preco/","Páginas de História do preço"],["/curiosidades/mercado/","Curiosidades sobre comida"]], corpo:`
Perguntar "o que mais subiu?" parece simples, mas a resposta depende de qual conta se faz. Um produto de R$ 2 que passa a custar R$ 5 subiu apenas três reais e, ao mesmo tempo, ficou 150% mais caro. Para comparar itens tão diferentes, este ranking usa a variação percentual entre 2015 e 2026 e coloca ao lado a inflação do mesmo intervalo.

Entraram só os produtos que têm preço registrado nos dois anos na História do preço do Tá Quanto?. Para a maior parte dos alimentos e itens de higiene, a fonte é a pesquisa do Procon-SP com o DIEESE na cidade de São Paulo, com os meses de dezembro de 2015 e outubro de 2026. A cesta básica, o botijão e a passagem de ônibus têm fontes próprias e vão até novembro ou ao valor em vigor em 2026. Leite de caixinha e pão francês ficaram de fora porque a nossa série deles começa em 2018.

## Como a conta é feita

O cálculo tem dois passos. Primeiro, dividimos o preço de 2026 pelo de 2015. No café, R$ 24,40 dividido por R$ 6,46 dá 3,78, ou seja, uma alta de 278%. Depois comparamos com o IPCA acumulado, o índice oficial de inflação do IBGE, que ficou em 72% no período. Dividindo 3,78 por 1,72 sobra um fator de 2,20: descontada a inflação, o café ficou 120% mais caro. A última coluna da tabela é justamente essa diferença real.

Repare que não se subtrai uma porcentagem da outra. Fazer 278 menos 72 daria 206, um número que não quer dizer nada, porque a inflação incide sobre o preço já corrigido, e não apenas sobre o preço antigo.

## O ranking

{{ranking}}

## O que chama atenção no topo

O café é um caso à parte. Ele subiu quase o dobro do segundo colocado e a maior parte da alta aconteceu depois de 2019, como mostra a [série completa do café](/historia-do-preco/cafe/). Logo depois vêm creme dental, margarina e óleo de soja. São compras pequenas, que passam despercebidas no total do carrinho, mas que multiplicaram de preço bem acima do índice geral.

A cesta básica aparece em quinto, com 147%. Ela é importante porque não é um produto só: reúne 13 alimentos calculados pelo DIEESE. Quando a cesta sobe bem mais que o IPCA, isso indica que comer o básico ficou proporcionalmente mais pesado, mesmo que outros preços da economia tenham se comportado melhor. A [página da cesta](/historia-do-preco/cesta-basica/) mostra os quatro pontos da série.

## Quem ficou atrás da inflação

Quatro itens subiram menos que o IPCA: macarrão com ovos, batata, açúcar refinado e a passagem de ônibus de São Paulo. Em termos reais, eles ficaram mais baratos, o que não significa que o preço na etiqueta caiu. O açúcar de 5 kg, por exemplo, ainda custa 52% a mais do que em 2015. Significa apenas que o restante dos preços andou mais depressa.

A passagem tem uma dinâmica própria. Tarifa de ônibus é decidida pela prefeitura e fica anos parada antes de um reajuste, então o resultado depende bastante de onde se corta a série. Veja os degraus na [página do ônibus](/historia-do-preco/onibus-sao-paulo/).

## Os cuidados antes de tirar conclusões

São retratos de dois meses, e não médias de dois anos inteiros. Alimento tem safra, e um mês ruim pode empurrar um item várias posições para cima. A batata é um bom exemplo: em 2019 ela custava menos que em 2015 e voltou a subir depois. Além disso, os preços são médias de uma cidade, no caso dos alimentos, e do país, no caso do botijão. Na sua vizinhança o valor pode ser outro.

Mesmo com essas ressalvas, o desenho geral é claro: dos 19 itens, 15 subiram acima da inflação. Se a sua sensação é de que o mercado pesou mais do que os índices mostram, ela tem algum apoio nestes números, ao menos para a lista de produtos que acompanhamos.

## Em dinheiro, a ordem muda

O percentual mostra o ritmo, mas não quanto sai do bolso. O quilo da muçarela subiu R$ 33,41 entre as duas pesquisas, e o da carne de primeira, R$ 30,64. O café, campeão percentual, acrescentou R$ 17,94 ao pacote, e o creme dental, vice-líder, apenas R$ 3,50. Na cesta básica, que reúne vários alimentos, a diferença passa de R$ 600.

Nenhuma das duas formas de olhar é a correta. Para saber o que pesa no orçamento, é preciso juntar o aumento em reais com a frequência da compra. Um item barato que entra no carrinho toda semana pode incomodar mais que um caro comprado duas vezes por ano.

## Os mesmos produtos, trecho a trecho

O ranking compara só o começo e o fim, e isso esconde idas e vindas. O feijão, que aparece no meio da tabela com 92%, já esteve a R$ 8,19 em 2022, caiu para R$ 6,09 no fim de 2025 e voltou a R$ 8,27 em 2026. Se o corte fosse 2025, ele estaria perto do fim da fila.

O açúcar faz o caminho parecido ao contrário: tinha chegado a R$ 21,26 em 2025 e recuou para R$ 17,78. O óleo de soja saltou de R$ 3,60 para R$ 8,60 entre 2019 e 2022 e depois cedeu um pouco. A lição é que um ranking depende das datas escolhidas, e por isso informamos sempre quais são.

Quer testar se a sua memória de preço está em dia? [Jogue a rodada de hoje](/) ou tente o modo [História do preço](/modo-historia-do-preco/).
`},
{ slug:"cesta-basica-ao-longo-dos-anos", titulo:"Quanto custava a cesta básica: 2015, 2019, 2022 e 2026", resumo:"A cesta do DIEESE em São Paulo, ano a ano pesquisado, medida em reais, em salários e contra a inflação.", relacionado:[["/historia-do-preco/cesta-basica/","Ficha da cesta básica"],["/blog/salario-minimo-e-precos/","Salário mínimo x preços"]], corpo:`
A cesta básica é uma das réguas mais usadas para falar do custo de vida no Brasil. Ela não tenta medir tudo o que uma família gasta: olha para um conjunto fixo de alimentos e pergunta quanto custa comprá-los. O cálculo que usamos é o do DIEESE para a cidade de São Paulo, com 13 itens. Desde 2024 a pesquisa é feita em parceria entre a Conab e o DIEESE.

Nossa série tem quatro pontos: 2015, 2019, 2022 e 2026. Não preenchemos os anos do meio com estimativa. Quem procura um ano específico que não está aqui deve consultar diretamente a pesquisa original, porque inventar um número entre dois conhecidos daria uma falsa impressão de precisão.

## A série, ano por ano

{{cesta}}

Em onze anos, a cesta saiu de R$ 412,12 para R$ 1.018,49. É uma alta de 147%, cerca do dobro dos 72% do IPCA no mesmo intervalo. Corrigida apenas pela inflação, a cesta de dezembro de 2015 valeria hoje algo perto de R$ 709,40.

## 2015 a 2019: uma subida parecida com a dos outros preços

No primeiro trecho, a cesta passou de R$ 412,12 para R$ 506,50, uma alta de 23%. A inflação do período foi de 18%. A comida básica andou um pouco na frente, mas sem se descolar. Para quem viveu esses anos, o carrinho encarecia no mesmo passo do aluguel, do transporte e de outras contas.

## 2019 a 2022: o salto

O segundo trecho é o que muda a história. A cesta foi a R$ 791,29, subindo 56% em três anos, enquanto o IPCA acumulou 22%. Vários itens individuais contam a mesma coisa nesse intervalo: o pacote de arroz de 5 kg subiu 63%, o litro de leite 62%, a dúzia de ovos 61% e o café em pó mais do que dobrou. Não foi um produto isolado puxando a conta.

## 2022 a 2026: mais calmo, mas ainda acima do índice

Entre 2022 e novembro de 2026 a cesta chegou a R$ 1.018,49, mais 29%, contra 19% de inflação. O ritmo diminuiu bastante, porém o nível alto alcançado antes não foi devolvido. Esse é um ponto que costuma confundir: quando a inflação desacelera, os preços param de subir tão depressa, e não voltam ao que eram.

## A cesta medida em salário mínimo

Em dezembro de 2015, o salário mínimo de R$ 788 pagava 1,9 cesta. Em novembro de 2026, o mínimo de R$ 1.621 pagava 1,6. O salário mais que dobrou no período e, ainda assim, compra menos cestas. Dito de outra forma, a cesta consumia pouco mais da metade de um mínimo em 2015 e passou a consumir quase dois terços.

Essa conta usa o salário bruto, sem descontos e sem benefícios, e serve para comparar épocas. Ela não diz como cada família divide o próprio orçamento, que inclui moradia, transporte, remédios e tudo mais que a cesta não cobre.

## Como usar esses números

Se você quer comparar o seu supermercado com a cesta, lembre que ela é uma composição fixa, calculada com metodologia própria. O total do seu carrinho inclui marcas diferentes, quantidades diferentes e itens de limpeza e higiene. A comparação mais justa é acompanhar sempre o mesmo produto, no mesmo tamanho, ao longo do tempo. É o que fazemos nas páginas de [História do preço](/historia-do-preco/).

## O que a cesta mostra que um produto sozinho não mostra

Acompanhar um único alimento pode enganar. Safra ruim derruba a colheita de um item sem mexer nos outros, e uma promoção forte faz o contrário. Ao somar vários produtos em quantidades fixas, a cesta suaviza esses solavancos e mostra a direção do conjunto.

Para ter uma ideia do que aconteceu com itens próximos dela, a pesquisa do Procon-SP com o DIEESE, na mesma cidade, registrou entre 2015 e 2026 estas mudanças: o quilo do feijão foi de R$ 4,31 para R$ 8,27; o pacote de arroz de 5 kg, de R$ 11,56 para R$ 21,98; o quilo da batata, de R$ 4,83 para R$ 7,75; e o da carne de primeira, de R$ 22,52 para R$ 53,16. São levantamentos diferentes do da cesta, com outra forma de coleta, e por isso os valores não devem ser somados para chegar ao total dela.

## Procurando o ano em que você nasceu?

Muita gente gostaria de digitar o ano de nascimento e ver a cesta daquela época. Com os dados que temos hoje, isso não é possível: a série começa em 2015. Preferimos mostrar quatro pontos verificados a preencher décadas com cálculos aproximados. Corrigir o valor de hoje pela inflação, por exemplo, produziria um número com cara de dado que ninguém nunca pagou.

Para os anos anteriores a 2015, vale procurar as publicações do próprio DIEESE, prestando atenção na moeda da época e na cidade pesquisada. Antes de julho de 1994 o país usava outras moedas, e os valores não podem ser comparados diretamente com os de hoje.

A época do ano também pesa em alguns alimentos. Nosso guia de [sazonalidade mês a mês](/blog/guia-da-sazonalidade/) explica por que certos itens ficam mais caros em datas previsíveis. E se quiser descobrir se você tem noção do preço das coisas, [jogue o Tá Quanto?](/).
`},
{ slug:"preco-do-cafe", titulo:"O café disparou: a história do preço do pacote de 500 g", resumo:"De R$ 6,46 a R$ 29,01 e depois R$ 24,40: o item que mais subiu entre os que acompanhamos.", relacionado:[["/historia-do-preco/cafe/","Tabela e fontes do café"],["/curiosidades/mercado/","Curiosidades sobre comida"]], corpo:`
Se um único produto resume a sensação de que o mercado ficou caro, é o café. Entre os itens que o Tá Quanto? acompanha desde 2015, nenhum multiplicou tanto de preço. O pacote de 500 g de café em pó, que custava R$ 6,46 no fim de 2015, apareceu a R$ 24,40 em outubro de 2026, na pesquisa do Procon-SP com o DIEESE na cidade de São Paulo.

## Os cinco pontos da série

{{cafe}}

## Quando o café ainda era previsível

De 2015 a 2019, o pacote foi de R$ 6,46 para R$ 7,39. A alta de 14% ficou abaixo dos 18% do IPCA. Ou seja, naquele intervalo o café ficou um pouco mais barato em termos reais. Quem formou a sua referência de preço nesses anos provavelmente ainda guarda na cabeça um pacote por menos de dez reais, e leva um susto toda vez que chega à prateleira.

Em 2019 o salário mínimo comprava 135 pacotes, o melhor momento de toda a série. É um número que ajuda a entender por que o café era visto como um item que quase não pesava na conta do mês.

## A virada

Entre 2019 e 2022, o preço passou de R$ 7,39 para R$ 15,48, mais do que o dobro. Entre 2022 e o fim de 2025, subiu outros 87%, até R$ 29,01. Somando os dois trechos, o pacote quase quadruplicou em seis anos. Nesse mesmo período, a inflação geral foi de poucas dezenas por cento, o que mostra que o movimento foi específico do produto.

Os nossos arquivos registram preços, e não as causas deles. Por isso não vamos atribuir a alta a um motivo determinado aqui. O que os dados permitem afirmar é o tamanho e o momento: a disparada está concentrada depois de 2019, e teve dois fôlegos.

## O recuo de 2026

Em outubro de 2026 o pacote estava a R$ 24,40, uma queda de 16% em relação a dezembro de 2025. É uma boa notícia, mas precisa de proporção. Mesmo com o recuo, o preço é mais de três vezes o de 2019. Se o café tivesse apenas acompanhado o IPCA desde 2015, o pacote sairia por volta de R$ 11,08.

A queda também lembra que preço não anda só para um lado. Quem acompanha promoções e troca de marca costuma perceber essas oscilações antes de elas aparecerem nos índices.

## Comparando com o resto da cozinha

O contraste fica claro quando colocamos o café ao lado de outros itens da mesma pesquisa. No mesmo intervalo de 2015 a 2026, o arroz de 5 kg subiu 90%, o feijão 92%, o óleo de soja 153% e o açúcar refinado 52%. O café subiu 278%. Em um café da manhã com pão, margarina e café, é ele quem mais mudou, embora a margarina também tenha subido bastante, 170%.

Em poder de compra, o salário mínimo levava 122 pacotes em 2015 e leva 66 em 2026. Vale a ressalva de sempre: é uma conta de comparação, com salário bruto.

## Como acertar o preço do café no jogo

No catálogo atual do Tá Quanto? aparecem embalagens de vários tamanhos e tipos, incluindo cafés especiais em grãos, que custam muito mais que o pó tradicional. Antes de chutar, confira o peso, se é em pó, em grãos ou em cápsula, e a marca. O preço médio da pesquisa é uma boa âncora para o pacote comum de meio quilo, mas não serve para um café especial de um quilo e meio.

## O que R$ 24,40 representam

Um pacote de 500 g a R$ 24,40 sai a R$ 48,80 o quilo. Em 2015, o quilo equivalia a R$ 12,92. Pensar por quilo ajuda quando a embalagem da prateleira é diferente: um pacote de 250 g pelo mesmo ritmo de preço custaria perto de R$ 12,20, embora embalagens pequenas costumem sair proporcionalmente mais caras.

Também dá para olhar o preço como parte do salário. Em 2019, um pacote consumia menos de 1% de um salário mínimo. Em dezembro de 2025, com o café a R$ 29,01 e o mínimo a R$ 1.518, consumia quase 2%. Em outubro de 2026, com o mínimo a R$ 1.621, voltou para cerca de 1,5%.

## Por que o susto é tão grande

O café é comprado com frequência e quase sempre o mesmo: mesma marca, mesmo tamanho, mesmo corredor. Isso faz dele uma referência pessoal. Quando um item assim triplica, a mudança é percebida de imediato, mais do que a de um eletrodoméstico que se troca a cada dez anos.

## Como ler a série sem exagerar

Os cinco pontos são fotografias de meses específicos, em uma cidade. Entre 2019 e 2022, por exemplo, não sabemos pela nossa tabela se a alta foi gradual ou concentrada em poucos meses. E o preço médio não é o menor preço: há marcas acima e abaixo dele. Use a série para entender a direção e a escala, e consulte a fonte de cada ano se precisar de mais detalhe.

Veja a [ficha completa do café](/historia-do-preco/cafe/) com o gráfico e os links das fontes, compare com os [produtos que mais subiram](/blog/produtos-que-mais-subiram/) ou vá direto [jogar](/).
`},
{ slug:"preco-da-gasolina-desde-2001", titulo:"Gasolina a R$ 1,68: o que aconteceu com o litro desde 2001", resumo:"Vinte e cinco anos de preço médio na bomba, ao lado do etanol, do diesel e do salário mínimo.", relacionado:[["/historia-do-preco/gasolina/","Tabela e fontes da gasolina"],["/curiosidades/combustivel-e-transporte/","Curiosidades de combustível"]], corpo:`
Em julho de 2001, o litro da gasolina comum custava em média R$ 1,68 no Brasil. Em novembro de 2026, R$ 6,47. Os valores vêm da série mensal da ANP, consultada por meio do site Brasil Medido, que a republica. Olhados sozinhos, os dois números sugerem que o combustível ficou quase quatro vezes mais caro. É verdade na etiqueta, mas não conta a história inteira.

## Gasolina, etanol e diesel lado a lado

{{gasolina}}

Os três combustíveis são médias nacionais, nos mesmos meses de referência. O diesel da tabela é o comum, e não o S10.

## A inflação correu mais que a gasolina

Entre julho de 2001 e novembro de 2026, o IPCA multiplicou o nível de preços por 4,4. A gasolina foi multiplicada por 3,85. Se o litro tivesse apenas acompanhado o índice, custaria hoje perto de R$ 7,40. Em termos reais, portanto, o ponto atual está cerca de 12% abaixo do de 2001.

Isso contraria a memória de muita gente, e há um motivo compreensível: combustível é comprado com frequência, o preço aparece em letras enormes na rua e cada reajuste vira assunto. Já os aumentos espalhados por centenas de outros produtos passam sem alarde.

## Trecho por trecho

De 2001 a 2002, o litro foi a R$ 2,00, subindo 19% contra 16% de inflação. Entre o fim de 2002 e o fim de 2010, o preço avançou só 30%, enquanto o IPCA acumulou 57%: foi um longo período em que abastecer ficou proporcionalmente mais barato. De 2010 a agosto de 2016 o litro chegou a R$ 3,65, alta de 40%, ainda abaixo dos 48% do índice.

De 2016 a 2018 o movimento se inverteu, com 20% de alta contra 8% de inflação. Entre 2018 e 2022 o preço subiu 14%, menos que o índice, e de dezembro de 2022 a novembro de 2026 subiu 30%, acima dos 19% do IPCA. Como são pontos isolados, há altos e baixos entre eles que a série não mostra.

## Quantos litros cabem num salário

Em 2001, o salário mínimo de R$ 180 comprava 107 litros. Em 2026, o de R$ 1.621 compra cerca de 250. Nos pontos da série, o salto acontece principalmente entre 2002 e 2016. Depois disso, a relação fica em uma faixa parecida, entre pouco mais de 200 e 250 litros.

## E o etanol?

O etanol hidratado saiu de R$ 1,01 em 2001 para R$ 4,26 em 2026. O diesel comum, de R$ 0,83 para R$ 6,99, foi o que mais se multiplicou entre os três. Quem escolhe entre álcool e gasolina no carro flex costuma comparar o preço de um com o do outro: na média de novembro de 2026, o etanol custava cerca de 66% do preço da gasolina. A conta certa para o seu veículo depende do consumo dele com cada combustível.

## O que esses números não dizem

Média nacional esconde diferenças grandes entre estados, cidades e até postos da mesma avenida. Também não explica as razões de cada mudança, que envolvem fatores fora do escopo desta página. Para a comparação entre épocas, porém, a média é o número mais justo que temos.

## O que um tanque representa

Para visualizar, pense em 50 litros. Em julho de 2001, completar essa quantidade custava em média R$ 84, o que era quase metade de um salário mínimo de R$ 180. Em novembro de 2026, os mesmos 50 litros saíam por R$ 323,50, perto de um quinto do mínimo de R$ 1.621. O valor na bomba ficou muito maior, e o esforço em relação ao salário, bem menor.

Essa conta é só uma régua. O gasto real de cada motorista depende da distância percorrida, do consumo do veículo, do trânsito e do jeito de dirigir. Quem depende do carro para trabalhar sente cada centavo, qualquer que seja a comparação histórica.

## Álcool ou gasolina ao longo do tempo

A relação entre o etanol e a gasolina também mudou entre os pontos da série. Em 2001, o litro do álcool custava 60% do da gasolina. Em 2002, 66%. Em 2016, 68%, e em 2022 chegou a 77%, o momento menos favorável ao etanol entre os que temos. Em 2026, voltou para 66%. Quem tem carro flex e decide no posto já viveu essas mudanças, mesmo sem anotar os números.

## Como usar no jogo

No modo História do preço, a gasolina pode aparecer com qualquer um dos sete anos. Guarde três âncoras: menos de R$ 2 no começo do século, na casa dos R$ 2,50 em 2010 e acima de R$ 4 a partir de 2018. Com elas, dificilmente o chute erra por muito.

## Por que comparar com meses e não com anos

Cada ponto da série é a média de um mês específico, escolhido para marcar uma época: julho de 2001, dezembro de 2002, dezembro de 2010, agosto de 2016, dezembro de 2018, dezembro de 2022 e novembro de 2026. Um preço médio anual daria números um pouco diferentes. Ao repetir as contas, use o IPCA entre os mesmos meses; misturar um preço de dezembro com a inflação de julho distorce o resultado, principalmente em anos de índice alto.

A [ficha da gasolina](/historia-do-preco/gasolina/) traz o gráfico e os links. Depois, veja [o que aconteceu com o botijão de gás](/blog/preco-do-botijao-de-gas/), que seguiu o caminho oposto, ou [jogue](/).
`},
{ slug:"salario-minimo-e-precos", titulo:"Salário mínimo x preços: o que dava para comprar em 2015 e em 2026", resumo:"O mínimo subiu 106% e a inflação 72%. Mesmo assim, em vários itens ele compra menos.", relacionado:[["/historia-do-preco/","História do preço"],["/blog/como-a-inflacao-muda-os-precos/","Como a inflação muda os preços"]], corpo:`
O salário mínimo nacional era de R$ 788 em 2015 e de R$ 1.621 em 2026, segundo a série do Banco Central. É uma alta de 106%. No mesmo período, o IPCA acumulou 72%. Pela média da economia, portanto, o mínimo ganhou poder de compra, algo em torno de 20%.

A média, porém, não vai ao mercado. Quando olhamos produto por produto, o resultado se divide. Fizemos a conta com os 19 itens da História do preço que têm valor registrado nos dois anos.

## Quantas unidades um salário mínimo comprava

{{salario}}

## Onde o salário rende menos

Dez dos 19 itens ficaram mais pesados. O exemplo mais forte é o café: um mínimo pagava 122 pacotes de 500 g em 2015 e paga 66 em 2026. O creme dental caiu de 413 para 300 tubos, e a margarina, de 536 para 408 potes. Na cesta básica, a conta passou de 1,9 para 1,6.

A regra por trás disso é simples. Como o salário foi multiplicado por pouco mais de 2, qualquer produto que subiu mais que 106% passou a caber menos vezes nele. Café, creme dental, margarina, óleo, cesta, muçarela, carne, leite em pó, botijão e sabão em pó passaram dessa marca.

## Onde rende mais

Nos outros nove, o salário ganhou. O pacote de 5 kg de açúcar passou de 67 para 91 por mínimo, o quilo de batata de 163 para 209, o macarrão de 381 para 470 pacotes. A passagem de ônibus de São Paulo é outro caso favorável: 225 viagens em 2015 e 306 em 2026. Arroz, feijão e frango também melhoraram um pouco, e ovos e papel higiênico ficaram praticamente no mesmo lugar.

## Por que a sensação pode ser pior que a média

Duas coisas ajudam a explicar. A primeira é que os itens que mais encareceram são justamente alguns de compra repetida, como café e óleo, que a gente vê o tempo todo. A segunda é o caminho percorrido: em 2022, vários produtos estavam muito mais pesados do que hoje. O mínimo comprava 60 pacotes de arroz, contra 68 em 2015, e só 114 dúzias de ovos, contra 159. Quem ficou com essa fotografia na memória pode não ter notado a recuperação posterior em alguns itens.

## Os limites da conta

Usamos o salário bruto do mês de referência de cada preço, sem INSS, sem vale, sem 13º e sem pisos regionais, que em alguns estados são maiores que o nacional. Também comparamos apenas dois momentos. E, claro, ninguém gasta o salário inteiro em um produto só: a ideia é apenas criar uma régua fácil de visualizar.

Os preços mais recentes são de 2026, por isso a comparação usa o mínimo vigente naquele ano. Quando houver preços mais novos no projeto, a régua deve ser refeita com o salário correspondente.

## O salário ano a ano

Para situar a comparação, vale ver como o mínimo evoluiu nos anos em que há preços na nossa série: R$ 788 em 2015, R$ 998 em 2019, R$ 1.212 em 2022, R$ 1.518 em 2025 e R$ 1.621 em 2026. O maior salto em valor nesse conjunto aconteceu entre 2022 e 2025, período em que vários alimentos ficaram estáveis ou caíram um pouco. É por isso que 2025 aparece como um ano relativamente bom em itens como feijão e arroz.

## Um carrinho de exemplo

Imagine uma compra pequena com um pacote de arroz de 5 kg, um quilo de feijão, um pacote de café de 500 g, uma dúzia de ovos e um quilo de carne de primeira. Com os preços do fim de 2015, o total seria de R$ 49,82, cerca de 6,3% de um salário mínimo. Com os de outubro de 2026, seria de R$ 117,91, cerca de 7,3%.

O exemplo junta itens que subiram muito, como café e carne, com outros que acompanharam melhor o salário, como arroz e ovos. O resultado é um carrinho um pouco mais pesado que onze anos antes, apesar de o mínimo ter crescido acima da inflação média. Com outra lista, o resultado mudaria, e é justamente esse o ponto: a inflação de cada pessoa depende do que ela compra.

## Renda não é só salário mínimo

Muitas famílias vivem com mais de um salário, com benefícios ou com renda variável. O mínimo é usado aqui por ser um valor oficial, igual para o país todo e conhecido em cada ano, o que permite repetir a conta sem suposições.

## Como refazer a conta com o seu produto

A fórmula cabe em uma linha: divida o salário mínimo do mês pelo preço do mesmo mês. O resultado é quantas unidades ele comprava. Depois, repita com os valores de hoje e compare. Use sempre o mesmo produto, no mesmo tamanho e, de preferência, na mesma loja. Se tiver um cupom fiscal antigo guardado, ele é uma ótima fonte, porque traz o preço e a data no mesmo papel. Anote os dois e você terá a sua própria série.

Cada produto tem a sua própria página com todos os anos pesquisados, e não apenas os dois extremos. Comece pela [lista completa](/historia-do-preco/), entenda [como o IPCA funciona](/blog/como-a-inflacao-muda-os-precos/) ou [teste o seu palpite](/).
`},
{ slug:"como-jogar-bem", titulo:"Como jogar bem o Tá Quanto?: estratégias para chutar perto", resumo:"Como a pontuação funciona e quais faixas de preço esperar em cada categoria do catálogo.", relacionado:[["/como-jogar/","Como jogar e FAQ"],["/blog/armadilhas-do-chute/","Armadilhas do chute"]], corpo:`
Ninguém sabe o preço de tudo. Quem joga bem costuma fazer outra coisa: parte de uma referência conhecida, ajusta pelo tamanho e pela marca, e evita os erros grandes. Entender a pontuação ajuda a perceber por que isso funciona.

## A pontuação mede proporção

Cada produto vale até 1.000 pontos. O que conta não é a diferença em reais, e sim quantas vezes o seu chute está acima ou abaixo do preço. Errar R$ 10 num sabonete é um desastre; errar R$ 10 numa geladeira é quase um acerto. Um chute pelo dobro e um chute pela metade valem a mesma coisa, e errar por quatro vezes ou mais zera a rodada.

{{pontos}}

A consequência prática: quando estiver em dúvida entre um valor baixo e um alto, o meio do caminho em termos de proporção é a aposta mais segura. Entre R$ 20 e R$ 80, por exemplo, o ponto equilibrado é R$ 40, e não R$ 50, porque 40 é o dobro de 20 e a metade de 80.

## Conheça o terreno de cada categoria

O catálogo brasileiro tem hoje 375 produtos. A tabela mostra a faixa central de cada categoria mais frequente: metade dos itens dela custa entre os dois valores da última coluna.

{{categorias}}

Use isso como ponto de partida. Apareceu uma bebida que você não conhece? Algo em torno de R$ 10 é um começo razoável. Um eletrodoméstico? Você está na casa dos milhares, e chutar R$ 300 vai custar caro em pontos. Os valores são dos preços conferidos nas lojas e datas indicadas no jogo.

## Comece fácil, depois arrisque

A rodada do dia tem três produtos fáceis e dois médios, sem os absurdos. É o melhor lugar para calibrar o olho. No [modo livre](/modo-livre/) dá para escolher só uma categoria e repetir até pegar o jeito, o que é ótimo para descobrir onde a sua noção de preço é mais fraca.

## Leia antes de digitar

O nome do produto carrega metade da resposta. Tamanho, peso, quantidade de unidades, capacidade de memória, voltagem e versão mudam o preço. Quando há um detalhe importante, como preço promocional, ele aparece antes do chute. A dificuldade mostrada no cartão também é uma dica: um item difícil costuma ser de nicho ou de preço fora do comum.

## Detalhes do teclado

Nos preços em reais, use vírgula para centavos. Digitar 60 significa sessenta reais. Se você quis dizer sessenta centavos, escreva 0,60. Parece bobo, mas é o tipo de distração que derruba uma boa rodada.

## Aprenda com a revelação

Depois de cada chute aparecem o preço real, a loja e a data. Vale abrir o link de vez em quando para ver o produto na origem. Em pouco tempo você passa a ter âncoras próprias: um perfume importado, uma fralda pacote grande, um console. É com elas que se chuta o resto.

## Quanto vale cada tipo de acerto

No compartilhamento da rodada, cada produto vira um quadradinho: verde a partir de 900 pontos, amarelo a partir de 700, laranja a partir de 400 e vermelho abaixo disso. Na prática, o verde pede um chute com erro por volta de 15% para cima ou 13% para baixo. O amarelo tolera até uns 50% acima. Saber disso muda a estratégia: não é preciso cravar centavos para fazer uma ótima rodada.

## Use uma escada de referências

Monte mentalmente alguns degraus. Itens de mercado e bebidas costumam ficar na casa das unidades ou dezenas. Beleza e pet variam de poucas a algumas centenas de reais. Roupas, calçados e esportes passeiam pelas centenas. Eletrônicos, celulares e eletrodomésticos vivem nas centenas altas e nos milhares. Carros e motos começam acima de R$ 10 mil no nosso catálogo. Antes de pensar no número exato, escolha o degrau.

## Marcas puxam o preço

Dois produtos com a mesma função podem custar valores muito diferentes. Um perfume importado, um console ou um celular topo de linha carregam o preço da marca e da versão. Quando o nome trouxer uma marca conhecida por ser cara, suba o palpite. Quando for um item genérico, desça.

## Não jogue no automático

Em uma sequência de produtos, é comum o cérebro repetir a escala do anterior. Depois de um carro, R$ 500 parece pouco; depois de um biscoito, parece uma fortuna. Respire, esqueça o item anterior e comece pela categoria do novo.

## Um treino de cinco minutos

Escolha no modo livre uma categoria que você conhece mal. Antes de cada chute, diga em voz baixa uma faixa, por exemplo "entre 50 e 100", e só então digite. Depois da revelação, veja se o preço caiu dentro dela. Quando as suas faixas começarem a acertar com frequência, estreite-as. Esse exercício ensina a reconhecer o quanto você sabe, o que é metade do jogo. A outra metade é não ter medo de errar.

Confira também as [armadilhas mais comuns](/blog/armadilhas-do-chute/), o passo a passo em [Como jogar](/como-jogar/) e, quando quiser, [faça a rodada de hoje](/).
`},
{ slug:"armadilhas-do-chute", titulo:"As armadilhas que fazem o chute de preço errar feio", resumo:"O que as faixas do catálogo mostram sobre onde é mais fácil se enganar.", relacionado:[["/curiosidades/truques-do-preco/","Como o preço engana o olho"],["/como-jogar/","Como jogar"]], corpo:`
O Tá Quanto? não coleta os chutes das pessoas para montar estatísticas, então não temos como dizer quais erros são os mais frequentes. O que dá para mostrar, olhando o catálogo, é onde a armadilha está armada: situações em que produtos parecidos custam valores muito diferentes, ou em que o hábito puxa o palpite para o lado errado.

## 1. Achar que a categoria tem um preço só

Esta é a maior de todas. Dentro de Casa, o catálogo vai de um detergente de R$ 3,29 a um sofá de R$ 3.999. Em Beleza, de um sabonete de R$ 3,89 a um perfume de R$ 1.047. Em Pet, de um sachê de R$ 3,90 a um saco grande de ração de R$ 399,16. O rótulo da categoria quase não ajuda sozinho; o nome do produto é que decide.

{{categorias}}

## 2. Subestimar o que é caro

Quase um quarto do catálogo, 86 produtos em 375, custa mais de R$ 1.000. No outro extremo, só 42 saem por até R$ 10. Quem joga pensando no supermercado tende a ficar preso em valores baixos. Carros e motos, celulares, eletrodomésticos e alguns instrumentos estão em outra ordem de grandeza.

{{faixas}}

## 3. Ignorar o tamanho

Um refrigerante em lata, uma garrafa de 2 litros e um fardo não têm o mesmo preço. O mesmo vale para ração, fralda, café e produtos de limpeza. Antes de olhar a marca, olhe o peso, o volume e a quantidade de unidades.

## 4. Chutar o preço cheio quando há promoção

Parte dos produtos foi conferida com preço promocional na loja, e isso é avisado antes do chute, no detalhe que muda o preço. Ler essa linha evita um palpite alto demais.

## 5. Arredondar demais

Preço de loja raramente é redondo. Dos 375 itens do catálogo brasileiro, 78 terminam em ,99 e 66 em ,90: juntos, são quase quatro em cada dez. Se a sua estimativa é "uns vinte", digitar 19,90 é um jeito sensato de fechar o chute. A diferença em pontos é pequena, mas ajuda.

## 6. Usar uma memória antiga

A referência que fica na cabeça costuma ser de alguns anos atrás. O café é o caso extremo: o pacote de 500 g saiu de R$ 7,39 em 2019 para R$ 24,40 em 2026 na pesquisa do Procon-SP e DIEESE. Quem chuta com o preço antigo erra por mais de três vezes e leva quase nada. Os [produtos que mais subiram](/blog/produtos-que-mais-subiram/) são um bom treino.

## 7. Errar a ordem de grandeza por distração

Um zero a mais ou a menos vale uma rodada inteira. Como a pontuação zera quando o chute está quatro vezes acima ou abaixo, conferir o número antes de confirmar é o hábito mais rentável do jogo.

## Um método que cobre quase tudo

Pergunte três coisas, nesta ordem: em que casa está o preço (dezenas, centenas, milhares)? Este exemplar é o básico ou o topo de linha? E o tamanho é maior ou menor que o usual? Responder a isso leva poucos segundos e corta os piores erros.

## Dois exemplos do catálogo

Celulares mostram bem o problema. O catálogo vai de um aparelho de entrada a R$ 899 a um modelo de R$ 12.499. Quem chuta "uns dois mil" para qualquer telefone acerta o meio da categoria, cujo valor central é R$ 2.537, mas erra feio nos extremos. O nome e a capacidade de memória são a pista.

Em Carros e motos, a distância é ainda maior: de uma moto de R$ 10.588 a um carro de R$ 169.990, ambos zero quilômetro. A categoria tem 13 itens, e o valor central é R$ 63.012. Aqui vale decidir primeiro se é moto ou carro, e depois se é popular ou não.

## A armadilha do "parece barato"

Alguns itens pequenos custam mais do que o tamanho sugere: acessórios de videogame, fórmulas infantis, rações especiais e cosméticos de marca. O volume engana o olho. O caminho é pensar em quem compra aquilo e para quê, em vez de olhar apenas a foto.

## A armadilha do "parece caro"

O contrário também acontece. Há caixas de som portáteis por menos de R$ 40 e tênis simples por menos de R$ 70 no catálogo. Quando o nome não traz marca forte nem especificação avançada, considere a versão econômica.

## Depois do erro

Errar faz parte e ensina. Olhe o preço real, a loja e a data, e pergunte o que você deixou passar: o tamanho, a marca ou a escala. Anotar mentalmente essa resposta vale mais do que decorar o número.

## E a moeda?

O jogo tem catálogos de cinco países, cada um com preços locais. Quem troca de real para iene ou libra costuma levar a escala junto e errar por muito. Antes de jogar em outra moeda, observe os primeiros resultados como calibragem: eles mostram o tamanho dos números naquele lugar. Converter de cabeça ajuda a começar, mas não resolve, porque o mesmo produto pode ser relativamente barato em um país e caro em outro.

Os valores citados são preços conferidos nas lojas indicadas em cada item, nas datas mostradas no jogo, e podem ter mudado. Veja também [como jogar bem](/blog/como-jogar-bem/) e [teste agora](/).
`},
{ slug:"guia-da-sazonalidade", titulo:"Preço de cada mês: o guia da sazonalidade no varejo brasileiro", resumo:"Por que algumas coisas ficam caras sempre na mesma época, e quando costuma valer a pena comprar.", relacionado:[["/preco-de-cada-mes/","Calendário mês a mês"],["/curiosidades/truques-do-preco/","Como o preço engana o olho"]], corpo:`
Muita coisa no comércio tem hora certa. A procura por ventilador não se espalha igualmente pelos doze meses, e o mesmo vale para cobertor, panetone ou material escolar. Quando todo mundo quer a mesma coisa ao mesmo tempo, o desconto some. Quando ninguém está pensando nela, o estoque parado vira promoção.

Este guia descreve padrões típicos de cada época do ano. Não são preços medidos pelo jogo e não valem como regra: cidade, clima, loja e campanha podem mudar tudo. Serve para planejar, e não para prever etiqueta.

## Primeiro trimestre: ressaca de dezembro e volta às aulas

Janeiro concentra a compra de material escolar, e o calor forte faz disparar a procura por ventilador e protetor solar. Em compensação, o que sobrou do Natal, como panetone e enfeites, entra em liquidação, e as lojas costumam fazer saldões de móveis e eletrodomésticos. Em fevereiro entram as fantasias e as bebidas geladas, por causa do Carnaval. Em março, a Quaresma aumenta a procura por peixe e bacalhau, os ovos de Páscoa chegam às prateleiras e o ventilador começa a sobrar.

## Segundo trimestre: datas de presente e primeiro frio

Abril é o mês do reajuste anual autorizado para medicamentos, então vale antecipar o que é de uso contínuo, sempre dentro da receita. Passada a Páscoa, o chocolate que sobrou aparece com desconto. Maio tem o Dia das Mães, que puxa flores, perfumes e cosméticos, e a coleção de frio chega com preço cheio. Junho é de festa junina e Dia dos Namorados: milho, amendoim e itens temáticos têm época marcada, enquanto ar-condicionado e moda praia ficam de lado.

## Terceiro trimestre: o auge e o fim do inverno

Em julho, as férias enchem voos e hotéis, e roupas de frio e cobertores vivem o pico de procura, sobretudo no Sul e no Sudeste. É também a hora em que ar-condicionado está menos disputado. Agosto traz os presentes do Dia dos Pais e o começo das liquidações de inverno. Em setembro os primeiros dias quentes reacendem o interesse por ventilador e itens de piscina, e os casacos que restaram ficam mais baratos.

## Quarto trimestre: a corrida do fim do ano

Outubro é do Dia das Crianças, com brinquedos em alta. Novembro mistura a chegada do panetone e dos enfeites de Natal com a Black Friday, voltada sobretudo para eletrônicos e eletrodomésticos. Dezembro concentra ceia, viagens, praia e refrigeração. Depois do dia 25, começa de novo o ciclo das sobras.

## Resumo em tabela

{{meses}}

## Três hábitos que valem mais que o calendário

Primeiro: compre fora do pico quando o produto não estraga e você tem onde guardar. Segundo: anote o preço algumas semanas antes de uma campanha, porque desconto só existe se houver um preço anterior de verdade para comparar. Terceiro: compare por unidade, quilo ou litro, já que embalagem de época costuma mudar de tamanho.

Também vale lembrar que época não é o mesmo que inflação. A sazonalidade faz o preço ir e voltar ao longo do ano; a inflação empurra o nível geral para cima com o tempo. Falamos disso em [como a inflação muda os preços](/blog/como-a-inflacao-muda-os-precos/).

## Quando esperar vale a pena, e quando não

Esperar funciona bem para o que é comprado por vontade e pode ser guardado: enfeites, roupas de uma estação que está acabando, um cobertor reserva. Funciona mal para o que é urgente. Um ventilador comprado no meio de uma onda de calor dificilmente sairá barato, e um material escolar deixado para depois do começo das aulas pode significar escolher entre o que sobrou.

Alimentos de época merecem uma observação. Perto da data, a oferta é grande, mas a procura também. O desconto costuma aparecer logo depois, quando a loja precisa esvaziar a prateleira, e então é preciso olhar a validade antes de levar em quantidade.

## O clima não é igual no país inteiro

O calendário acima pensa sobretudo no ritmo do Sul e do Sudeste, onde as estações são mais marcadas. Em boa parte do Norte e do Nordeste, o ventilador e o ar-condicionado têm procura o ano todo, e a roupa de frio tem pouco espaço. Adapte a leitura à sua região.

## Datas que mudam de lugar

Carnaval e Páscoa não têm dia fixo, e isso desloca os efeitos entre fevereiro, março e abril. As campanhas das lojas também mudam de ano para ano. Use o guia como lembrete do que observar, e confirme na prateleira o que de fato está acontecendo.

## Um plano simples para o ano

Anote no começo do ano as compras maiores que você já sabe que fará. Para cada uma, marque o mês de menor procura e pesquise o preço um pouco antes. Quando ele chegar, você terá como saber se a oferta é real.

Para consultar um mês específico no celular, use o [calendário interativo](/preco-de-cada-mes/). E, para treinar o olho, [jogue a rodada de hoje](/).
`},
{ slug:"como-a-inflacao-muda-os-precos", titulo:"Como a inflação corrói o preço das coisas: o IPCA na prática", resumo:"O que é o índice oficial, como ele acumula e por que o seu café não obedece à média.", relacionado:[["/historia-do-preco/","História do preço"],["/curiosidades/dinheiro-e-inflacao/","Curiosidades de dinheiro"]], corpo:`
Inflação é o aumento geral dos preços ao longo do tempo. O efeito no bolso é que a mesma nota compra menos coisas. No Brasil, o índice oficial é o IPCA, calculado pelo IBGE a partir de uma cesta ampla de gastos das famílias: alimentação, moradia, transporte, saúde, educação e outros.

## Os últimos onze anos

A tabela abaixo foi calculada a partir das variações mensais publicadas pelo Banco Central na série 433. Pequenas diferenças de arredondamento em relação ao número anual divulgado são possíveis.

{{ipca}}

Repare na diferença entre os anos. Em 2015 o índice passou de 10%, em 2017 ficou abaixo de 3%, e em 2021 voltou aos dois dígitos. Mesmo nos anos calmos, o número é positivo: os preços continuaram subindo, só que mais devagar.

## Inflação se acumula por multiplicação

Um erro comum é somar as porcentagens. Duas altas seguidas de 10% não dão 20%, e sim 21%, porque a segunda incide sobre um preço já aumentado. Ao longo de muitos anos a diferença fica enorme. De 2001 a 2026, o IPCA multiplicou o nível de preços por cerca de 4,4. Algo que custava R$ 100 em meados de 2001 precisaria custar perto de R$ 440 no fim de 2026 só para ter ficado no mesmo lugar.

## Preço nominal e preço real

O valor escrito na etiqueta é o preço nominal. Quando descontamos a inflação, temos o preço real, que mostra se algo ficou mais caro ou mais barato em relação ao conjunto da economia. A gasolina é um bom exemplo: foi de R$ 1,68 em 2001 para R$ 6,47 em 2026, uma alta nominal grande, mas inferior à do índice. Em termos reais, ficou um pouco mais barata entre os dois pontos.

O botijão de gás fez o contrário. Saiu de R$ 17,19 para R$ 115,23, sendo multiplicado por 6,7, bem acima dos 4,4 da inflação.

## Por que o seu item não segue o índice

O IPCA é uma média ponderada. Dentro dela há produtos que disparam e outros que quase não mudam. Entre 2015 e 2026, com IPCA de 72%, o café em pó subiu 278%, a carne de primeira 136%, o arroz 90% e o açúcar 52%. Safra, custos e procura agem sobre cada item de um jeito. Por isso duas pessoas com hábitos diferentes sentem inflações diferentes, mesmo morando na mesma cidade.

## Quando o preço mudava todo dia

Quem nasceu depois do Plano Real talvez ache estranho, mas em 1993 o IPCA passou de 2.400% no ano. O real começou a circular em julho de 1994, e comparações de preço ficaram muito mais simples desde então. Há mais sobre isso nas [curiosidades sobre dinheiro](/curiosidades/dinheiro-e-inflacao/).

## Faça a sua própria conta

Escolha um preço antigo de que você se lembre, com o ano. Multiplique pelas altas de cada ano seguinte, uma de cada vez. O resultado é quanto aquilo custaria se tivesse apenas acompanhado a média. Compare com o preço de hoje e você saberá se o produto ficou de fato mais caro. Nas páginas de [História do preço](/historia-do-preco/) essa comparação já vem pronta, e no [modo História](/modo-historia-do-preco/) dá para testar o palpite.

## Um exemplo passo a passo

Pegue o quilo de carne de primeira, que custava R$ 22,52 em dezembro de 2015. O IPCA acumulado daquele mês até outubro de 2026 foi de 72%. Multiplicando R$ 22,52 por 1,72, chegamos a cerca de R$ 38,63. Esse seria o preço se a carne tivesse acompanhado a média. O registrado foi R$ 53,16, quase 38% acima.

Agora o contrário, com o açúcar de 5 kg. Ele custava R$ 11,71, o que corrigido daria R$ 20,08. Foi registrado a R$ 17,78. Mesmo 52% mais caro na etiqueta, ficou cerca de 11% mais barato em termos reais.

## Desinflação não é preço caindo

Quando o noticiário diz que a inflação caiu, normalmente significa que os preços estão subindo mais devagar. O índice de 2022, de cerca de 5,8%, foi bem menor que o de 2021, acima de 10%, e mesmo assim os preços subiram nos dois anos. Queda geral de preços tem outro nome, deflação, e é rara quando se olha o ano inteiro. Em nenhum dos anos da tabela acima o índice fechou negativo.

## Onde olhar o número oficial

O IBGE divulga o IPCA todo mês, e o Banco Central mantém a série histórica em seu sistema público. Os dois são gratuitos. Ao comparar, escolha o mês inicial e o final com cuidado, porque alguns meses a mais mudam o resultado quando a inflação está alta.

## O que o índice não é

O IPCA não é o preço de um produto, nem a inflação da sua casa. É uma referência comum, que permite conversar sobre épocas diferentes usando a mesma régua.

Depois, veja [o que o salário mínimo compra](/blog/salario-minimo-e-precos/), que é a outra metade da história: preço subir só pesa se a renda não subir junto.
`},
{ slug:"preco-do-botijao-de-gas", titulo:"Botijão de gás: de R$ 17 a mais de R$ 100", resumo:"Sete pontos do preço médio do botijão de 13 kg, de 2001 a 2026.", relacionado:[["/historia-do-preco/botijao-de-gas/","Tabela e fontes do botijão"],["/blog/preco-da-gasolina-desde-2001/","A gasolina no mesmo período"]], corpo:`
Poucas despesas são tão difíceis de adiar quanto o gás de cozinha. Quando o botijão acaba, ele precisa ser trocado, esteja o preço como estiver. Em julho de 2001, a troca de um botijão de 13 kg custava em média R$ 17,19. Em novembro de 2026, R$ 115,23. Os números são médias nacionais da ANP, consultadas pelo site Brasil Medido.

## A série completa

{{glp}}

## Uma alta bem maior que a da inflação

Entre o primeiro e o último ponto, o preço foi multiplicado por 6,7. O IPCA, no mesmo intervalo, multiplicou por 4,4. Se o botijão tivesse acompanhado o índice, custaria por volta de R$ 75,70. Em termos reais, ele está cerca de 50% mais caro do que em 2001.

É o contrário do que aconteceu com a gasolina, que subiu menos que o IPCA no mesmo período. Os dois são derivados de energia vendidos ao consumidor, mas a trajetória de cada um foi muito diferente.

## Quatro momentos

De 2001 a 2005 o preço foi de R$ 17,19 para R$ 30,50, um salto de 77% contra 44% de inflação. Depois veio um período de calma: entre 2005 e 2010 o botijão subiu 25%, praticamente igual ao índice, e de 2010 a 2015 subiu 42%, também muito perto dos 41% do IPCA.

A partir de 2015 os aumentos voltaram a se destacar. De 2015 a 2019 foram 28%, contra 18%. O trecho mais brusco é o de 2019 a 2022, de R$ 69,24 para R$ 109,18, alta de 58% em três anos. É o momento em que o botijão cruza a barreira dos cem reais entre os nossos pontos. De 2022 a 2026, o avanço foi de apenas 6%, enquanto a inflação chegou a 19%.

## E em relação ao salário

Aqui a história surpreende. Em 2001, o salário mínimo de R$ 180 pagava 10,5 botijões. Em 2026, o de R$ 1.621 paga 14,1. Ou seja, mesmo tendo subido muito mais que a inflação, o gás pesa hoje menos sobre um salário mínimo do que no início da série, porque o mínimo cresceu ainda mais.

O melhor momento foi 2015, com 14,6 botijões por salário. O pior, entre os pontos pesquisados, foi 2005, com 9,8. Em 2022 a relação era de 11,1.

## Média nacional e preço da sua rua

A troca de botijão varia bastante conforme o estado, a distância até a distribuidora, a entrega e a forma de pagamento. Por isso é comum pagar bem mais ou bem menos que a média. Para comparar épocas, ela continua sendo a régua mais justa, porque é calculada sempre do mesmo jeito pela mesma agência.

Note também que o preço é o do gás, numa troca de vasilhame. Quem compra o primeiro botijão paga ainda pelo próprio recipiente, o que não entra na série.

## Para lembrar na hora do chute

No modo História do preço, o botijão pode cair com qualquer um desses anos. Uma boa âncora: perto de R$ 17 no começo dos anos 2000, na casa dos R$ 30 a 40 até 2010, pouco acima de R$ 50 em 2015 e acima de R$ 100 a partir de 2022.

## O botijão na comparação com outros gastos

Entre 2015 e 2026, o preço do botijão subiu 113%, para um IPCA de 72%. No mesmo intervalo, na pesquisa de alimentos em São Paulo, a carne de primeira subiu 136%, o arroz 90% e o feijão 92%. Ou seja, cozinhar ficou mais caro pelos dois lados: pelo que vai na panela e pelo fogo que a aquece.

A passagem de ônibus de São Paulo, por outro exemplo, subiu 51% no período. Cada serviço e produto essencial seguiu o seu próprio ritmo, e é por isso que olhar um índice só não basta para entender o orçamento de uma casa.

## Quanto isso dá por mês

Quanto dura um botijão depende do número de pessoas e de quanto se cozinha. Em uma conta hipotética de um botijão a cada dois meses, o gasto mensal seria de cerca de R$ 8,60 em 2001, R$ 27 em 2015 e R$ 57,60 em 2026, usando as médias da série. Faça a conta com o intervalo da sua casa para ter um número que se aplique a você.

## Por que guardar a data de cada ponto

Os meses não são os mesmos em todos os anos: há pontos de julho, de dezembro e de novembro. A diferença é pequena diante de uma série de 25 anos, mas importa quando se comparam pontos próximos. Por isso a tabela e a ficha do produto informam a referência de cada valor, e o IPCA usado na comparação é calculado entre esses mesmos meses.

## Como o botijão aparece no resto do site

Além desta leitura, o botijão está nas [curiosidades de combustível e transporte](/curiosidades/combustivel-e-transporte/), ao lado da gasolina, do etanol, do diesel e das passagens. Ler os quatro juntos ajuda a perceber que "energia ficou cara" é uma frase ampla demais: alguns itens correram na frente da inflação e outros ficaram para trás, e a resposta muda conforme os anos que se escolhe comparar.

Veja a [ficha do botijão](/historia-do-preco/botijao-de-gas/) com o gráfico, compare com a [gasolina](/blog/preco-da-gasolina-desde-2001/) ou [jogue agora](/).
`},
{ slug:"preco-do-ingresso-de-cinema", titulo:"O preço do cinema: quanto custava e quanto custa um ingresso", resumo:"O preço médio da ANCINE de 2015 a 2025 ficou abaixo da inflação.", relacionado:[["/historia-do-preco/ingresso-de-cinema/","Tabela e fontes do cinema"],["/blog/como-a-inflacao-muda-os-precos/","Como a inflação funciona"]], corpo:`
"Cinema virou programa de luxo" é uma frase que se ouve bastante. Os dados da ANCINE, a agência que acompanha o setor, contam algo um pouco diferente, ao menos quando se olha a média paga no país. Em 2015, o ingresso custava em média R$ 13,59. Em 2025, R$ 20,40.

## A série

{{cinema}}

## O que é preço médio do ingresso

Antes de comparar com o valor que você vê na bilheteria, vale entender o número. O preço médio do ingresso, ou PMI, divide a arrecadação das salas pelo total de entradas. Nele estão a meia-entrada, as promoções de dia de semana, os convênios e as sessões baratas, junto com salas especiais mais caras. Por isso a média costuma ficar bem abaixo do preço cheio de um sábado à noite.

Quem paga inteira numa sala premium de shopping vê um valor muito maior, e isso não contradiz a série. São medidas diferentes.

## Abaixo da inflação

A alta de 2015 a 2025 foi de 50%. A inflação, comparando a média anual do índice nos dois anos, foi de 69%. Em termos reais, o ingresso médio ficou cerca de 11% mais barato. Se tivesse acompanhado o IPCA, estaria em torno de R$ 23,02.

O caminho foi gradual: R$ 15,00 em 2017, R$ 15,81 em 2019 e R$ 17,48 em 2022. Não há, nos pontos que temos, um salto como o visto no café ou no botijão em outros anos.

## Quantas sessões cabem no salário

Em 2015, um salário mínimo pagava 58 ingressos médios. Em 2025, 74. Considerando o salário vigente em dezembro de cada ano, o cinema ficou mais acessível ao longo da série. Isso não quer dizer que ir ao cinema saia barato: o passeio costuma incluir transporte, pipoca e bebida, que não entram nesta conta e podem custar mais que a própria entrada.

## Por que a sensação pode ser outra

Há algumas explicações possíveis que vale considerar, sem que os nossos dados permitam medir cada uma. A referência de quem vai pouco ao cinema pode ser a de anos muito antigos. Salas com tecnologias especiais puxam para cima o preço que mais chama atenção. E o gasto total do programa pesa na lembrança mais que o ingresso sozinho.

## Como pagar menos

Os caminhos mais comuns são conhecidos: conferir se você tem direito à meia-entrada, olhar o dia promocional do cinema da sua cidade, ver se o banco, a operadora ou o plano que você já paga oferece desconto e comparar sessões em horários diferentes. Regras e benefícios mudam de rede para rede, então confirme antes de sair de casa.

## No jogo

No modo História do preço, o ingresso aparece com dois anos diferentes: um como pista e o outro para você chutar. Lembre que a média nacional sobe devagar, de poucos reais entre um ponto e outro. Exagerar na alta é o erro mais fácil de cometer aqui.

## O que a média esconde

Dois cinemas na mesma cidade podem cobrar valores muito diferentes para o mesmo filme. O horário, o dia da semana, o tipo de sala, o formato da exibição e a localização pesam na conta. A média nacional junta tudo isso e por isso é estável: mudanças em um grupo pequeno de salas quase não a movem.

Isso torna o PMI bom para olhar tendência e ruim para decidir onde ir no sábado. Para essa segunda pergunta, o caminho é consultar a programação da rede que fica perto de você.

## Comparando com outros preços

Enquanto o ingresso médio subiu 50% entre 2015 e 2025, outros itens que acompanhamos andaram muito mais depressa. O café em pó, entre 2015 e o fim de 2025, foi de R$ 6,46 para R$ 29,01, e o quilo da carne de primeira, de R$ 22,52 para R$ 48,29. Em 2015, um ingresso médio valia cerca de dois pacotes de café. Em 2025, menos de um.

Essa comparação não diz que um é mais importante que o outro. Mostra apenas que o mesmo dinheiro mudou de valor de forma desigual conforme o que se compra.

## Por que a série termina em 2025

O dado anual depende do fechamento do ano pela agência. O último ponto disponível nos nossos arquivos é o de 2025, e não estimamos o de 2026. Quando houver um número publicado e conferido, a tabela poderá ser atualizada. Até lá, a comparação com o salário mínimo e com a inflação usa apenas os anos presentes na série.

## A conta de um programa em família

Usando só o ingresso médio, quatro entradas custariam R$ 54,36 em 2015 e R$ 81,60 em 2025. Em relação ao salário mínimo de cada ano, isso equivale a cerca de 6,9% em 2015 e 5,4% em 2025. É uma conta ilustrativa: descontos para crianças e estudantes já estão embutidos na média, e o gasto real da sua família pode ficar acima ou abaixo dela, dependendo de quantos pagam inteira.

Veja a [ficha do ingresso](/historia-do-preco/ingresso-de-cinema/), entenda [o IPCA](/blog/como-a-inflacao-muda-os-precos/) ou [jogue a rodada do dia](/).
`},
{ slug:"como-conferimos-na-pratica", titulo:"Os bastidores de um preço: o que conferir antes de confiar num número", resumo:"Loja, data, tamanho e promoção: o que faz um preço ser comparável.", relacionado:[["/como-conferimos-os-precos/","Nossa metodologia"],["/blog/armadilhas-do-chute/","Armadilhas do chute"]], corpo:`
"Quanto custa um café?" não tem resposta única. Depende do tamanho, da marca, da loja, da cidade, do dia e até da forma de pagamento. Um jogo de preços só funciona se cada número vier com contexto suficiente para ser conferido. Este texto explica o raciocínio por trás das regras que estão resumidas na página [Como conferimos os preços](/como-conferimos-os-precos/).

## Um preço sem origem é só um palpite

É fácil escrever um valor que parece certo. O difícil é poder mostrar de onde ele saiu. Por isso cada produto do catálogo guarda quatro informações juntas:

- o valor em moeda local;
- o nome da loja ou da fonte;
- o link da página consultada;
- a data em que o valor foi visto.

As quatro andam juntas. Se o preço é revisto, todas mudam. Atualizar só o número e deixar a data antiga criaria um registro que nunca existiu.

## Por que a data importa tanto

Preço de internet muda depressa. O mesmo produto pode custar um valor de manhã e outro à tarde. A data diz ao jogador a que momento o número se refere. Quando você abre o link e encontra algo diferente, o mais provável é que a loja tenha mudado desde a coleta.

Nos catálogos atuais, as datas vão de novembro de 2026 a janeiro de 2027, variando por país e por item. A tabela mostra a situação de cada moeda.

{{metodologia}}

## Comparar o comparável

Nas séries antigas, o maior cuidado é manter o mesmo produto. Um pacote de 500 g em 2015 deve ser comparado a um pacote de 500 g em 2026, não à embalagem menor que tomou o lugar na prateleira. Quando a medida, a versão ou a forma de cálculo muda, a comparação perde sentido. É por isso que o diesel da nossa série é identificado como comum, e o ingresso como preço médio.

## Promoção não é mentira, mas precisa de aviso

Muitos valores de loja são promocionais. Descartá-los seria ignorar o preço que as pessoas de fato pagam; escondê-los induziria ao erro. A solução é anotar o detalhe e mostrá-lo antes do chute.

## O que fazemos quando não há fonte

Se um produto some da loja e não encontramos outra fonte confiável, ele não recebe um valor estimado. Também não corrigimos um preço velho pela inflação para fingir que é atual. A inflação entra nas nossas páginas apenas como comparação, sempre identificada como tal.

## Como um visitante pode conferir

Toque no nome da loja depois do chute para abrir a página de origem. Olhe se o tamanho é o mesmo e se o preço mostrado lá é à vista, com cupom, para assinante ou parcelado. Se achar uma diferença que não se explica pela data, mande o nome do produto, o país e o link para taquanto.jogo@gmail.com. Erros acontecem, inclusive os das próprias lojas, e um aviso é o jeito mais rápido de corrigir.

## Um lembrete final

O Tá Quanto? é um jogo. Ele não vende produtos, não promete o menor preço e não recomenda lojas. Os valores servem para brincar e para desenvolver a noção de quanto as coisas custam. Antes de comprar, consulte a loja.

## Quatro erros que queremos evitar

O primeiro é trocar o produto sem perceber. Lojas mantêm o mesmo endereço e mudam a versão, o tamanho ou o kit. Por isso o nome no catálogo descreve o item com detalhe, e a conferência precisa ler a página inteira, não só o número grande.

O segundo é confundir preço à vista, parcelado e com cupom. A mesma página pode exibir três valores. O que importa é saber qual foi registrado e anotar quando ele tinha uma condição.

O terceiro é aceitar um erro da própria loja. Às vezes um cadastro traz um valor fora de qualquer padrão. Esse tipo de caso deve ser revisto, e o aviso de quem joga ajuda muito.

O quarto é misturar países. Cada moeda tem o seu próprio catálogo, com produtos e lojas locais. Não convertemos o preço brasileiro para dólar para preencher o catálogo americano, porque o resultado não seria o preço de ninguém.

## E as fontes antigas?

Para preços do passado, não há como visitar a prateleira. Dependemos de pesquisas publicadas, informes de agências, tarifas oficiais e, em alguns casos, catálogos e tabloides da época. Fontes diferentes têm métodos diferentes, e por isso cada ponto mostra a sua. Quando a origem é um site que republica dados de terceiros, como acontece com a série de combustíveis, isso é informado.

## O que você pode esperar de nós

Não prometemos que todo preço esteja certo o tempo todo, e nenhum site que lida com lojas poderia prometer. O que procuramos oferecer é o caminho para conferir: de onde veio, quando foi visto e como avisar.

Quer ver a teoria na prática? [Jogue a rodada de hoje](/) e repare nas informações que aparecem ao lado de cada preço. Depois, leia sobre as [armadilhas do chute](/blog/armadilhas-do-chute/).
`}
];
