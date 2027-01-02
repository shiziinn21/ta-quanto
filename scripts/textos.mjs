// Textos editoriais usados por scripts/gerar-paginas.mjs. Edite aqui e rode o gerador.
export const HISTORIA = {
"arroz-5kg": { slug:"arroz", titulo:"Quanto custava o arroz de 5 kg", unidade:["pacote","pacotes"], texto:[
"O pacote de 5 kg passou de R$ 11,56, no fim de 2015, para R$ 21,98 em outubro de 2026. É quase o dobro, e um pouco mais do que a inflação do mesmo intervalo explicaria: corrigido só pelo IPCA, ele estaria perto de R$ 19,83.",
"A subida não foi em linha reta. Até 2019 o preço mal se mexeu; o salto aparece entre 2019 e 2022, quando o pacote passou dos R$ 20. Em dezembro de 2025 estava um pouco abaixo do ponto de 2022, e em 2026 voltou a subir.",
"Medido em salário mínimo, o retrato é menos duro: em 2015 um mínimo pagava 68 pacotes; no último levantamento, cerca de 74. O pior momento da série foi 2022, com 60."]},
"feijao-carioquinha-1kg": { slug:"feijao", titulo:"Quanto custava o quilo do feijão carioquinha", unidade:["quilo","quilos"], texto:[
"O feijão é o item de vai e volta desta lista. O quilo custava R$ 4,31 em 2015, chegou a R$ 8,19 em 2022, caiu para R$ 6,09 no fim de 2025 e apareceu a R$ 8,27 em outubro de 2026.",
"Na ponta a ponta, subiu 92%, contra 72% do IPCA. Mas quem olhasse só 2025 veria um feijão barato em relação ao salário: era possível levar 249 quilos com um mínimo, o melhor resultado de toda a série. Dez meses depois, eram 196.",
"É um bom lembrete para o jogo: em alimento de safra, o ano do chute muda muito a resposta, e o preço mais recente nem sempre é o mais alto que já houve."]},
"cafe-em-po-500g": { slug:"cafe", titulo:"Quanto custava o café em pó de 500 g", unidade:["pacote","pacotes"], texto:[
"Nenhum alimento desta seleção se afastou tanto da inflação. O pacote de meio quilo saiu de R$ 6,46 em 2015 para R$ 24,40 em 2026, 3,8 vezes o preço. Pelo IPCA, custaria hoje cerca de R$ 11,08.",
"A maior parte da disparada veio depois de 2019, quando o pacote ainda estava em R$ 7,39. Em 2022 já passava de R$ 15 e, no fim de 2025, chegou a R$ 29,01.",
"O último ponto traz um alívio: R$ 24,40, 16% abaixo de 2025. Ainda assim, um salário mínimo paga hoje 66 pacotes; em 2019 pagava 135, o dobro."]},
"leite-uht-1l": { slug:"leite", titulo:"Quanto custava o litro de leite de caixinha", unidade:["litro","litros"], texto:[
"A série do leite começa em 2018, com a caixinha a R$ 2,40. Em outubro de 2026 ela saía por R$ 5,71, uma alta de 138% num período em que o IPCA subiu 51%.",
"Houve uma pausa no meio: o litro custava R$ 4,61 em 2022 e R$ 4,46 no fim de 2025. O ponto de 2026 rompe esse patamar.",
"Em poder de compra, o salário mínimo perdeu terreno para o leite: de 397 litros em 2018 para 284 em 2026. O ponto mais apertado foi 2022, com 263."]},
"ovos-brancos-duzia": { slug:"ovos", titulo:"Quanto custava a dúzia de ovos", unidade:["dúzia","dúzias"], texto:[
"A dúzia de ovos brancos custava R$ 4,97 em 2015 e R$ 10,10 em outubro de 2026. O preço dobrou, ficando 18% acima do que a inflação sozinha levaria.",
"O curioso está nos últimos três pontos: R$ 10,63, R$ 10,04 e R$ 10,10. Depois do salto até 2022, os levantamentos mostram a dúzia girando em torno dos dez reais.",
"Como o salário mínimo continuou subindo nesse meio tempo, a conta voltou ao começo: eram 159 dúzias por mínimo em 2015 e são cerca de 160 em 2026, depois de cair a 114 em 2022."]},
"carne-de-primeira-kg": { slug:"carne", titulo:"Quanto custava o quilo da carne de primeira", unidade:["quilo","quilos"], texto:[
"Entre os alimentos daqui, a carne é o que subiu em todos os levantamentos: R$ 22,52 em 2015, R$ 29,99 em 2019, R$ 42,01 em 2022, R$ 48,29 em 2025 e R$ 53,16 em 2026.",
"No total, o quilo ficou 136% mais caro, quase 38% acima da inflação. Se tivesse acompanhado o IPCA, custaria por volta de R$ 38,63.",
"O salário mínimo compra hoje uns 30 quilos, contra 35 em 2015. A diferença parece pequena, mas equivale a ficar sem cerca de quatro quilos e meio por mês se todo o salário virasse carne, o que ninguém faz, mas ajuda a comparar."]},
"pao-frances-kg": { slug:"pao-frances", titulo:"Quanto custava o quilo do pão francês", unidade:["quilo","quilos"], texto:[
"O pão francês é o comportado da cesta. O quilo foi de R$ 11,59 em 2018 para R$ 18,07 em 2026, alta de 56%, muito perto dos 51% do IPCA no mesmo intervalo.",
"O trecho mais forte foi entre 2019 e 2022, quando saiu de R$ 11,95 para R$ 16,21. Depois disso, os aumentos foram bem menores.",
"Por isso o salário mínimo hoje leva mais pão que no começo da série: perto de 90 quilos, contra 82 em 2018."]},
"gasolina-comum-litro": { slug:"gasolina", titulo:"Quanto custava o litro da gasolina", unidade:["litro","litros"], texto:[
"Em julho de 2001, o litro da gasolina comum custava em média R$ 1,68. Em novembro de 2026, R$ 6,47. O susto é grande, mas a inflação do período foi maior: o IPCA multiplicou os preços por 4,4, e a gasolina, por 3,85.",
"Em outras palavras, se o litro tivesse apenas acompanhado o índice, estaria em torno de R$ 7,40.",
"O salário mínimo conta a história com mais força: pagava 107 litros em 2001 e paga cerca de 250 hoje. Quase todo esse ganho já tinha acontecido até 2016; dali em diante a relação ficou relativamente estável.",
"Os valores são médias nacionais; o preço na bomba varia bastante de cidade para cidade."]},
"glp-botijao-13kg": { slug:"botijao-de-gas", titulo:"Quanto custava o botijão de gás de 13 kg", unidade:["botijão","botijões"], texto:[
"O botijão é o oposto da gasolina: subiu bem mais que a inflação. Custava R$ 17,19 em 2001 e R$ 115,23 em 2026, 6,7 vezes o preço, contra 4,4 vezes do IPCA.",
"Pelo índice, ele sairia hoje por cerca de R$ 75,70. O trecho mais brusco dos levantamentos vai de 2019 a 2022, quando passou de R$ 69,24 para R$ 109,18.",
"Mesmo assim, o salário mínimo compra mais botijões agora (14) do que em 2001 (10,5), porque o mínimo cresceu ainda mais. Em 2015 essa relação era a melhor da série, com 14,6."]},
"onibus-municipal-sp": { slug:"onibus-sao-paulo", titulo:"Quanto custava o ônibus em São Paulo", unidade:["passagem","passagens"], texto:[
"A tarifa básica do ônibus municipal de São Paulo era de R$ 3,00 em 2011 e é de R$ 5,30 desde janeiro de 2026. A alta, de 77%, ficou bem abaixo da inflação: corrigida pelo IPCA, a passagem de 2011 valeria uns R$ 6,82.",
"Tarifa não muda todo mês: ela anda em degraus. O valor de R$ 4,40, por exemplo, ficou parado de 2020 a 2024.",
"Com um salário mínimo dava para pagar 182 passagens em 2011; com o de 2026, 306. Não entra nessa conta nenhum benefício, integração ou gratuidade."]},
"cesta-basica-sp": { slug:"cesta-basica", titulo:"Quanto custava a cesta básica em São Paulo", unidade:["cesta","cestas"], texto:[
"A cesta básica calculada pelo DIEESE para a cidade de São Paulo reúne 13 alimentos. Ela custava R$ 412,12 em dezembro de 2015 e R$ 1.018,49 em novembro de 2026.",
"São 147% de alta, contra 72% do IPCA: a comida essencial encareceu bem mais que a média dos preços. Se tivesse andado junto com o índice, a cesta estaria perto de R$ 709.",
"O salário mínimo pagava 1,9 cesta em 2015 e paga 1,6 em 2026. Vale notar que, desde 2024, a pesquisa é feita em parceria entre a Conab e o DIEESE."]},
"ingresso-cinema": { slug:"ingresso-de-cinema", titulo:"Quanto custava o ingresso de cinema", unidade:["ingresso","ingressos"], anual:true, texto:[
"O preço médio do ingresso no Brasil, calculado pela ANCINE, era de R$ 13,59 em 2015 e de R$ 20,40 em 2025. A média inclui meia-entrada e promoções, por isso é menor que o valor cheio na bilheteria.",
"A alta de 50% ficou abaixo da inflação do período, de 69%. Em termos reais, o ingresso médio ficou cerca de 11% mais barato.",
"Um salário mínimo passou a pagar 74 entradas, contra 58 em 2015. Isso vale para a média nacional: sala, dia da semana e cidade mudam bastante o preço."]}
};

export const ARTIGOS = [
{ slug:"mercado", titulo:"O preço da comida no Brasil em 14 curiosidades",
  resumo:"Café, arroz, feijão, carne, ovos e a cesta básica: o que os levantamentos mostram.",
  intro:["Quase todo mundo tem um preço de referência na cabeça: o café de quando morava com os pais, o arroz de antes da pandemia. O problema é que a memória guarda o número e esquece o ano.",
  "Os dados abaixo vêm principalmente da pesquisa de preços do Procon-SP com o DIEESE, na cidade de São Paulo. São retratos de meses específicos, não médias do ano inteiro, e por isso servem melhor para notar a direção do que para prever o preço na sua esquina."],
  blocos:[["O que mais disparou",[0,1,8,9]],["O básico do prato",[2,3,4,6]],["Nem tudo só sobe",[10,11]],["Na geladeira e no banheiro",[5,7,12,21]]],
  fim:"Reparou que alguns itens recuaram entre um levantamento e outro? Safra, oferta e época do ano mexem no preço de comida nos dois sentidos. A comparação justa é sempre entre o mesmo produto, no mesmo tamanho." },
{ slug:"combustivel-e-transporte", titulo:"Combustível e transporte: quanto custava sair de casa",
  resumo:"Gasolina, etanol, diesel, botijão, ônibus e metrô, de 2001 para cá.",
  intro:["Poucos preços são tão vigiados quanto o do combustível e o da passagem. Eles aparecem na rua, em letras grandes, e qualquer mudança vira assunto.",
  "Para comparar com justiça é preciso lembrar que o salário mínimo e o nível geral de preços também mudaram muito. Um litro a um real, em 2001, não era tão barato quanto parece hoje."],
  blocos:[["No posto e na cozinha",[13,14,15,16]],["No transporte público",[17,18,19]]],
  fim:"Combustíveis aqui são médias nacionais da ANP; tarifas de ônibus e metrô são as de cada cidade e andam em degraus, ficando paradas por um bom tempo e subindo de uma vez." },
{ slug:"dinheiro-e-inflacao", titulo:"Real, inflação e as notas: um pouco de história",
  resumo:"O nascimento do real, a época em que o preço mudava todo dia e as notas novas.",
  intro:["Comparar preços de anos diferentes só faz sentido porque o dinheiro é o mesmo desde 1994. Antes disso, o Brasil trocou de moeda várias vezes, e o número na etiqueta perdia o significado em poucos meses.",
  "Quem cresceu depois do Plano Real talvez estranhe a ideia de remarcar preço várias vezes na mesma semana. Foi a rotina de muita gente."],
  blocos:[["Antes e depois de 1994",[24,25]],["As notas",[26,27]]],
  fim:"Mesmo com inflação muito menor que a daquela época, os aumentos se acumulam. É por isso que as páginas de História do preço comparam cada produto com o IPCA do período." },
{ slug:"truques-do-preco", titulo:"Como o preço engana o olho",
  resumo:"O ,99, a embalagem que encolhe, o preço por quilo e outras réguas.",
  intro:["Chutar preço é um ótimo exercício para perceber como a gente se deixa levar por atalhos. O olho pega o primeiro número, a embalagem grande parece vantagem, o preço redondo parece caro.",
  "Reunimos aqui hábitos que ajudam a olhar a etiqueta com um pouco mais de calma, e alguns produtos que viraram régua para comparar épocas."],
  blocos:[["Olhe duas vezes",[29,30,31]],["Réguas do dia a dia",[28,20,22,23]]],
  fim:"No mercado, vale conferir o peso antes do preço. No jogo, vale ler o detalhe que aparece antes do chute: tamanho, versão e quantidade mudam a resposta." }
];

// Padrões típicos de varejo — conteúdo editorial, não são dados do catálogo.
export const MESES = [
["Janeiro",[["Material escolar","a volta às aulas concentra as compras em poucas semanas."],["Ventilador","o calor forte faz a procura disparar."],["Protetor solar","é alta temporada de praia e piscina."]],[["Panetone","sobrou do Natal e as lojas querem liberar espaço."],["Enfeites de Natal","a data passou e o estoque vai para a liquidação."],["Móveis e eletrodomésticos","é tempo de saldão para queimar o estoque do fim de ano."]]],
["Fevereiro",[["Fantasias e adereços","o Carnaval puxa a procura."],["Bebidas geladas","calor e folia aumentam o consumo."],["Uniforme escolar","quem deixou para depois compra junto com o começo das aulas."]],[["Brinquedos","é um mês sem data de presente para crianças."],["Material escolar","depois da corrida de janeiro, aparecem as promoções."],["Enfeites de fim de ano","o que restou segue com desconto."]]],
["Março",[["Peixes e bacalhau","a Quaresma aumenta a procura."],["Ovos de Páscoa","chegam às lojas e, com a data perto, têm pouco desconto."],["Colomba","é produto de época, vendido quase só agora."]],[["Ventilador","o verão acaba e a procura cai."],["Moda praia","as lojas começam a trocar a coleção."],["Fantasias","o Carnaval já passou."]]],
["Abril",[["Remédios","é o mês do reajuste anual de preços autorizado para medicamentos."],["Chocolate","quando a Páscoa cai em abril, a procura se concentra antes dela."],["Cobertor","as primeiras noites frias do Sul e Sudeste aquecem a procura."]],[["Ovos de Páscoa","passada a data, o que sobrou costuma ser liquidado."],["Roupas de verão","saldo da coleção antiga."],["Ar-condicionado","fora da temporada, há mais espaço para desconto."]]],
["Maio",[["Flores","o Dia das Mães concentra a procura."],["Perfumes e cosméticos","estão entre os presentes mais comprados para a data."],["Roupas de frio","a coleção nova chega com preço cheio."]],[["Ar-condicionado","o frio afasta o comprador."],["Artigos de praia","baixa temporada."],["Ventilador","pouca procura no outono."]]],
["Junho",[["Milho e amendoim","são a base das festas juninas."],["Itens de festa junina","bandeirinhas, roupas xadrez e doces típicos têm época certa."],["Presentes de namorados","a data valoriza flores, chocolate e perfume."]],[["Ventilador","segue fora de temporada."],["Ar-condicionado","o inverno reduz a procura."],["Moda praia","estoque parado pede desconto."]]],
["Julho",[["Roupas de frio","é o auge do inverno no Sul e Sudeste."],["Cobertor","as noites mais frias aumentam a procura."],["Passagens e hospedagem","férias escolares enchem voos e hotéis."]],[["Ar-condicionado","é o período de menor procura."],["Artigos de praia","quase ninguém está comprando."],["Ventilador","fica encalhado no frio."]]],
["Agosto",[["Presentes do Dia dos Pais","ferramentas, eletrônicos e roupas masculinas ganham procura."],["Churrasco","o almoço da data puxa carne e carvão."],["Moda primavera","as coleções novas começam a aparecer."]],[["Roupas de inverno","as lojas liquidam antes de o calor chegar."],["Cobertor","entra em saldo junto com o inverno."],["Aquecedor","a procura cai no fim do frio."]]],
["Setembro",[["Ventilador","os primeiros dias quentes reacendem a procura."],["Itens de jardim e piscina","a primavera leva as pessoas para fora."],["Roupas leves","coleção nova com preço cheio."]],[["Casacos","sobras do inverno com desconto."],["Aquecedor","fora de temporada."],["Ofertas de setembro","várias redes fazem campanhas de desconto perto do 7 de Setembro."]]],
["Outubro",[["Brinquedos","o Dia das Crianças concentra a procura."],["Ventilador e ar-condicionado","o calor aperta em boa parte do país."],["Moda praia","a temporada vai se aproximando."]],[["Cobertor","ninguém está pensando em frio."],["Roupas de inverno","restos de estoque saem mais barato."],["Aquecedor","procura mínima."]]],
["Novembro",[["Panetone","chega às prateleiras em clima de novidade."],["Enfeites de Natal","a temporada de decoração começa."],["Ar-condicionado","o calor aumenta a procura e a fila de instalação."]],[["Eletrônicos","a Black Friday concentra ofertas."],["Eletrodomésticos","também entram na Black Friday; compare com o preço de antes."],["Roupas de inverno","seguem fora de época."]]],
["Dezembro",[["Ar-condicionado","o começo do verão é o pico de procura."],["Artigos de praia","férias e calor enchem o litoral."],["Itens da ceia","aves natalinas, frutas secas e espumante têm procura concentrada."]],[["Roupas de inverno","é a estação oposta."],["Cobertor","baixa procura."],["Panetone depois do dia 25","o que sobra começa a ganhar desconto."]]]
];
