<?php
require_once "api/src/models/Cargo.php";
require_once "api/src/DAO/CargoDAO.php";
require_once "api/src/http/Response.php";
require_once "api/src/utils/Logger.php";

/**
 * Classe [ControlCargo]
 * Esta classe segue a convenção RESTful onde o 
 * - index()     → lista todos os recursos
 * - show($id)   → exibe um recurso específico
 * - store()     → cria um novo recurso
 * - edit($id) → atualiza um recurso existente
 * - destroy($id)→ remove um recurso
 *
 * A função utiliza o DAO (Data Access Object) para acessar os dados do banco
 * e retorna uma resposta JSON padronizada com código HTTP correspondente.
 *
 * Esta classe faz parte de uma API REST didática desenvolvida com o objetivo de
 * ensinar, de forma simples e prática, os principais conceitos da arquitetura REST
 * e do padrão de projeto MVC (Model-View-Controller).
 *
 * A API realiza o CRUD completo (Create, Read, Update, Delete) das tabelas `cargo` e `funcionario`,
 * sendo ideal para estudantes e desenvolvedores que estão começando com PHP moderno e boas práticas de organização.
 *
 * A construção passo a passo desta API está disponível gratuitamente na playlist do YouTube:
 * https://www.youtube.com/playlist?list=PLpdOJd7P4_HsiLH8b5uyFAaaox4r547qe
 *
 * @author      Hélio Esperidião
 * @copyright   Copyright (c) 2025 Hélio Esperidião
 * @license     GPL (GNU General Public License)
 * @website http://helioesperidiao.com
 * @github https://github.com/helioesperidiao
 * @linkedin https://www.linkedin.com/in/helioesperidiao/
 * @youtube https://www.youtube.com/c/HélioEsperidião
 */


class CargoControl
{
    /**
     * Retorna todos os cargos cadastrados no banco de dados.
     *
     * Este método utiliza a camada DAO (Data Access Object) para buscar todos os registros
     * de cargos e envia uma resposta HTTP com os dados encontrados.
     *
     * O nome "index" é uma convenção em controladores MVC que representa
     * a listagem de recursos — no caso, cargos.
     *
     * @return never Este método termina a execução ao enviar a resposta e encerrar o script,
     * o que impede qualquer retorno subsequente.
     */
    public function index(): never
    {
        // Cria uma instância do DAO para acessar os dados no banco
        $cargoDAO = new CargoDAO();

        // Obtém todos os cargos cadastrados
        $cargos = $cargoDAO->readAll();

        // Envia a resposta JSON com os dados encontrados
        (new Response(
            success: true,
            message: 'Dados selecionados com sucesso',
            data: ['cargos' => $cargos],
            httpCode: 200
        ))->send();

        // Encerra a execução do script
        exit();
    }


    /**
     * Exibe um cargo específico com base no ID fornecido.
     *
     * Este método segue a convenção RESTful onde o nome "show" indica
     * a ação de exibir um único recurso identificado por um ID.
     * É comum em controladores REST usar nomes como:
     * - show($id)   → exibe um recurso específico
     * A função utiliza o DAO (Data Access Object) para acessar os dados do banco
     * e retorna uma resposta JSON padronizada com código HTTP correspondente.
     *
     * @param int $idCargo ID do cargo a ser buscado no banco de dados.
     * @return never Este método termina a execução com uma resposta HTTP e não retorna valor.
     */
    public function show(int $idCargo): never
    {
        // Instancia a camada de acesso a dados (DAO) responsável pelos cargos
        $cargoDAO = new CargoDAO();

        // Busca um cargo pelo ID fornecido
        $cargo = $cargoDAO->readById(idCargo: $idCargo);

        // Verifica se o cargo foi encontrado com sucesso
        if (isset($cargo)) {
            (new Response(
                success: true,
                message: 'Cargo encontrado com sucesso',
                data: ['cargos' => $cargo], // Enviado como array por padronização, mesmo com um único item
                httpCode: 200   // Envia uma resposta HTTP 200 (OK) com o cargo encontrado
            ))->send();
        } else {
            // Envia uma resposta HTTP 404 (Not Found) se o cargo não for localizado
            (new Response(
                success: false,
                message: 'Cargo não encontrado',
                httpCode: 404
            ))->send();
        }

        // Garante que a execução seja encerrada após o envio da resposta
        exit();
    }


    /**
     * Controlador responsável por retornar uma lista paginada de cargos.
     *
     * Este método segue a lógica REST para listagem parcial de recursos, útil em
     * sistemas com grande volume de dados. Permite ao cliente requisitar dados por
     * página e definir quantos registros deseja receber por requisição.
     *
     * O nome `listPaginated` indica que se trata de uma listagem paginada,
     * diferenciando de métodos como `index()`, que podem retornar todos os dados
     * sem paginação.
     *
     * @param int|null $page Número da página solicitada (a contagem começa em 1).
     * @param int|null $limit Quantidade de registros por página.
     * @return never O método envia a resposta ao cliente e encerra a execução.
     */
    public function listPaginated(int $page = 1, int $limit = 10): never
    {
        // Garante que o número da página seja no mínimo 1
        if ($page < 1) {
            $page = 1;
        }

        // Garante um limite mínimo de registros por página
        if ($limit < 1) {
            $limit = 10;
        }

        // Instancia a camada DAO para acessar o banco de dados
        $cargoDAO = new CargoDAO();

        // Obtém a lista paginada de cargos, passando número da página e limite
        $cargos = $cargoDAO->readByPage(page: $page, limit: $limit);

        // Cria e envia a resposta com os dados, incluindo info de paginação
        (new Response(
            success: true,
            message: 'Cargos recuperados com sucesso',
            data: [
                'page' => $page,       // Página atual
                'limit' => $limit,     // Registros por página
                'cargos' => $cargos    // Lista de cargos retornados
            ],
            httpCode: 200
        ))->send();

        // Interrompe a execução após enviar a resposta
        exit();
    }

    /**
     * Controlador responsável por **armazenar** (store) um novo cargo no banco de dados.
     *
     * O nome do método `store` segue a convenção dos frameworks baseados em arquitetura MVC,
     * como Laravel, onde `store` indica que o recurso está sendo **persistido pela primeira vez**.
     *
     * Este método é responsável por receber os dados de entrada,
     * transformá-los em um objeto da entidade `Cargo`,
     * e repassá-los para a camada DAO que cuida da persistência no banco.
     *
     * @param stdClass $stdCargo Objeto genérico contendo os dados recebidos da requisição.
     * Espera-se que a estrutura seja: { "cargo": { "nomeCargo": "..." } }
     *
     * @return never Esta função não retorna valor, pois finaliza a execução com `exit()`
     * após enviar uma resposta HTTP padronizada.
     */
    public function store(stdClass $stdCargo): never
    {
        // Cria um novo objeto Cargo e define seu nome com base nos dados recebidos
        $cargo = new Cargo();
        $cargo->setNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo);

        // Instancia o DAO responsável por interações com o banco de dados
        $cargoDAO = new CargoDAO();

        // Chama o método 'create' do DAO para persistir o novo cargo no banco
        // e obtém o objeto já inserido (com ID gerado, por exemplo)
        $novocargo = $cargoDAO->create($cargo);

        // Monta e envia a resposta padronizada com os dados do novo cargo criado
        (new Response(
            success: true,
            message: 'Cargo cadastrado com sucesso',
            data: ['cargos' => $novocargo],
            httpCode: 200
        ))->send();

        // Finaliza a execução da aplicação imediatamente após envio da resposta
        exit();
    }
    /**
     * Controlador responsável por **atualizar** um cargo existente.
     *
     * O nome do método `edit` segue a convenção padrão da arquitetura MVC,
     * indicando que este método é utilizado para **editar um recurso já existente**
     * no banco de dados. Ele se diferencia do método `store`, que é utilizado
     * para criar novos registros.
     *
     * @param stdClass $stdCargo Objeto contendo os dados a serem atualizados,
     * espera-se a seguinte estrutura: { "cargo": { "idCargo": 1, "nomeCargo": "Técnico" } }
     *
     * @return never Este método não retorna valor, pois finaliza sua execução com `exit()`
     * após o envio de uma resposta HTTP padronizada.
     */
    public function edit(stdClass $stdCargo): never
    {
        // Instancia o DAO responsável pelas operações de banco de dados
        $cargoDAO = new CargoDAO();

        // Cria um objeto da entidade Cargo e define os dados recebidos
        $cargo = (new Cargo())
            ->setIdCargo(idCargo: $stdCargo->cargo->idCargo)
            ->setNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo);

        // Tenta atualizar o cargo no banco de dados
        if ($cargoDAO->update(cargo: $cargo) == true) {
            // Caso a atualização seja bem-sucedida, envia resposta com status 200
            (new Response(
                success: true,
                message: "Atualizado com sucesso",
                data: ['cargos' => $cargo],
                httpCode: 200
            ))->send();
            exit();
        } else {
            // Se a atualização falhar (ex: nome duplicado), envia resposta com status 400
            (new Response(
                success: false,
                message: "Não foi possível atualizar o cargo.",
                error: [
                    'codigoError' => 'validation_error',
                    'message' => 'Não é possível atualizar para um cargo que já existe',
                ],
                httpCode: 400
            ))->send();
            exit();
        }
    }


    /**
     * Controlador responsável por excluir (destruir) um cargo do sistema.
     *
     * O nome do método `destroy` segue a convenção de nomenclatura em controladores
     * de arquitetura MVC (Model-View-Controller), indicando que este método é utilizado
     * para **remover permanentemente um recurso existente**, neste caso um `Cargo`.
     * Ele corresponde ao verbo HTTP DELETE.
     *
     * @param int $idCargo ID do cargo a ser removido.
     * @return never Este método não retorna valor, pois finaliza sua execução com `exit()`
     * após o envio de uma resposta HTTP.
     */
    public function destroy(int $idCargo): never
    {
        // Instancia o DAO responsável pelas operações no banco de dados
        $cargoDAO = new CargoDAO();

        // Verifica se a exclusão foi bem-sucedida
        if ($cargoDAO->delete(idCargo: $idCargo) == true) {
            // 204 No Content: operação realizada com sucesso, sem conteúdo na resposta
            (new Response(httpCode: 204))->send();
        } else {
            // Envia resposta de erro caso a exclusão não tenha sido realizada
            (new Response(
                success: false,
                message: 'Não foi possível excluir o cargo',
                error: [
                    'cod' => 'delete_error',
                    'message' => 'O cargo não pode ser excluído'
                ],
                httpCode: 400
            ))->send();
            exit();
        }
    }


    /**
     * Controlador responsável por exportar os dados dos cargos em formato CSV.
     *
     * O nome do método `exportCSV` foi escolhido para indicar que se trata de uma funcionalidade de
     * **exportação de dados** especificamente no formato CSV, conforme convenções de nomenclatura na
     * arquitetura MVC. A escolha de um nome mais específico, como "exportCSV", torna claro que a exportação
     * será feita nesse formato e não em outro tipo de arquivo.
     *
     * @return never O método não retorna valor, pois finaliza sua execução com `exit()` após gerar a saída.
     * 
     * Esse método faz a exportação de todos os cargos registrados no sistema em formato CSV, enviando os dados
     * diretamente para o usuário para que ele possa realizar o download.
     */
    public function exportCSV(): never
    {
        // Instancia o DAO para obter todos os cargos cadastrados
        $cargoDAO = new CargoDAO();
        $cargos = $cargoDAO->readAll();

        // Define os cabeçalhos HTTP apropriados para download de arquivo CSV
        header(header: 'Content-Type: text/csv; charset=utf-8');
        header(header: 'Content-Disposition: attachment; filename="cargos.csv"');

        // Abre a saída padrão para escrita do CSV como se fosse um arquivo
        $saida = fopen(filename: 'php://output', mode: 'w');

        // Escreve os cabeçalhos do CSV (títulos das colunas)
        fputcsv(stream: $saida, fields: ['ID', 'Nome do Cargo']);

        // Escreve os dados de cada cargo na planilha
        foreach ($cargos as $cargo) {
            fputcsv(stream: $saida, fields: [
                $cargo->getIdCargo(),
                $cargo->getNomeCargo()
            ]);
        }

        // Fecha o "arquivo" após a escrita
        fclose(stream: $saida);

        // Finaliza a execução após envio do arquivo
        exit();
    }


    /**
     * Controlador responsável por exportar os dados dos cargos em formato JSON.
     *
     * O nome do método `exportJSON` segue a convenção de nomenclatura semântica para indicar que o
     * formato de exportação será JSON. Esse método é utilizado quando desejamos **exportar os dados** para
     * um arquivo no formato JSON, permitindo que o usuário baixe as informações — neste caso, os cargos
     * cadastrados.
     *
     * @return never O método não retorna valor, pois finaliza sua execução com `exit()` após gerar a saída.
     */
    public function exportJSON(): never
    {
        // Instancia o DAO para obter todos os cargos cadastrados
        $cargoDAO = new CargoDAO();
        $cargos = $cargoDAO->readAll();

        // Define os cabeçalhos HTTP apropriados para download de arquivo JSON
        header(header: 'Content-Type: application/json; charset=utf-8');
        header(header: 'Content-Disposition: attachment; filename="cargos.json"');

        // Cria um array de dados de cargos para ser convertido para JSON
        $exportar = [];
        foreach ($cargos as $cargo) {
            // Cria um novo objeto Cargo e preenche com os dados do cargo atual
            $novoCargo = new Cargo();
            $novoCargo
                ->setIdCargo(idCargo: $cargo->getIdCargo())
                ->setNomeCargo(nomeCargo: $cargo->getNomeCargo());

            // Adiciona o cargo ao array de exportação
            $exportar[] = $novoCargo;
        }

        // Prepara a resposta com os dados dos cargos
        $resposta = [
            'cargos' => $exportar
        ];

        // Converte os dados para JSON e imprime
        echo json_encode(value: $resposta);

        // Finaliza a execução após envio do arquivo
        exit();
    }


    /**
     * Controlador responsável por exportar os dados dos cargos em formato XML.
     *
     * O nome do método `exportXML` segue a convenção de nomenclatura semântica para indicar que o
     * formato de exportação será XML. Esse método é utilizado quando desejamos **exportar os dados** para
     * um arquivo no formato XML, permitindo que o usuário baixe as informações — neste caso, os cargos
     * cadastrados.
     * @return never O método não retorna valor, pois finaliza sua execução com `exit()` após gerar a saída.
     */
    public function exportXML(): never
    {
        // Instancia o DAO para obter todos os cargos cadastrados
        $cargoDAO = new CargoDAO();
        $cargos = $cargoDAO->readAll();

        // Define os cabeçalhos HTTP apropriados para download de arquivo XML
        header(header: 'Content-Type: application/xml; charset=utf-8');
        header(header: 'Content-Disposition: attachment; filename="cargos.xml"');

        // Cria um novo objeto SimpleXMLElement para armazenar o conteúdo XML
        $xml = new SimpleXMLElement('<cargos/>');

        // Adiciona os dados dos cargos ao XML
        foreach ($cargos as $cargo) {
            // Cria um elemento <cargo> para cada cargo
            $cargoXML = $xml->addChild(qualifiedName: 'cargo');

            // Adiciona os dados do cargo como elementos dentro de <cargo>
            $cargoXML->addChild(qualifiedName: 'idCargo', value: $cargo->getIdCargo());
            $cargoXML->addChild(qualifiedName: 'nomeCargo', value: $cargo->getNomeCargo());
        }

        // Exibe o conteúdo XML gerado
        echo $xml->asXML();

        // Finaliza a execução após envio do arquivo
        exit();
    }



    /**
     * Controlador responsável por importar dados de cargos a partir de um arquivo XML.
     *
     * O nome do método `importXML` segue a convenção de nomenclatura semântica, indicando que o formato de
     * entrada será XML. Este método é utilizado para importar cargos de um arquivo XML enviado pelo usuário,
     * processar os dados e armazená-los no banco de dados.
     *
     * O formato de entrada XML esperado deve ser semelhante ao seguinte:
     * 
     * <cargos>
     *     <cargo>
     *         <idCargo>1</idCargo>
     *         <nomeCargo>Gerente</nomeCargo>
     *     </cargo>
     *     <cargo>
     *         <idCargo>2</idCargo>
     *         <nomeCargo>Assistente</nomeCargo>
     *     </cargo>
     * </cargos>
     *
     * Onde cada elemento `<cargo>` contém os dados `idCargo` e `nomeCargo` do cargo a ser importado.
     *
     * @param array $file O arquivo XML enviado pelo formulário HTML para importação.
     * @return never O método não retorna valor, pois finaliza sua execução com `exit()` após enviar a resposta.
     */
    public function importXML(array $xmlFile): never
    {
        // Obtém o nome temporário do arquivo XML enviado pelo formulário HTML
        $nomeTemporario = $xmlFile['tmp_name'];

        // Carrega o XML a partir do arquivo temporário
        $xml = simplexml_load_file(filename: $nomeTemporario);

        // Verifica se o arquivo XML foi carregado corretamente
        if (!$xml) {
            // Caso o XML não seja carregado, envia uma resposta de erro
            (new Response(
                success: false,
                message: 'Erro ao carregar o arquivo XML',
                httpCode: 400
            ))->send();
            exit();  // Finaliza a execução após enviar o erro
        }

        // Instancia o CargoDAO para manipulação dos dados dos cargos no banco
        $cargoDAO = new CargoDAO();
        $cargosCriados = [];  // Array para armazenar os cargos criados com sucesso
        $cargosNaoCriados = [];  // Array para armazenar os cargos que não foram criados

        // Loop para processar cada cargo no arquivo XML
        foreach ($xml->cargo as $cargoNode) {
            // Cria um novo objeto da classe Cargo e define seus atributos
            $cargo = new Cargo();
            $cargo->setIdCargo(idCargo: (int) $cargoNode->idCargo)  // Define o ID do cargo
                ->setNomeCargo(nomeCargo: (string) $cargoNode->nomeCargo);  // Define o nome do cargo

            // Tenta criar o cargo no banco de dados utilizando o DAO
            $cargoCriado = $cargoDAO->create(cargo: $cargo);

            if ($cargoCriado == false) {
                // Se o cargo não foi criado, adiciona à lista de cargos não criados
                $cargosNaoCriados[] = $cargo;
            } else {
                // Se o cargo foi criado com sucesso, adiciona à lista de cargos criados
                $cargosCriados[] = $cargo;
            }
        }

        // Resposta de sucesso contendo os cargos criados e os que não foram criados
        (new Response(
            success: true,
            message: 'Importação realizada com sucesso',
            data: [
                "cargosCriados" => $cargosCriados,
                "cargosNaoCriados" => $cargosNaoCriados,
            ],
            httpCode: 200
        ))->send();

        exit();  // Finaliza a execução após enviar a resposta
    }


    /**
     * Controlador responsável por importar dados de cargos a partir de um arquivo CSV.
     *
     * O nome do método `importCSV` segue a convenção de nomenclatura semântica, indicando que o formato de
     * entrada será CSV. Este método é utilizado para importar cargos de um arquivo CSV enviado pelo usuário,
     * processar os dados e armazená-los no banco de dados.
     *
     * O formato de entrada CSV esperado deve ter a seguinte estrutura:
     * 
     * idCargo,nomeCargo
     * 1,Gerente
     * 2,Assistente
     *
     * Onde cada linha do CSV representa um cargo, com o primeiro valor sendo o `idCargo` e o segundo o `nomeCargo`.
     *
     * @param array $file O arquivo CSV enviado pelo formulário HTML para importação.
     * @return never O método não retorna valor, pois finaliza sua execução com `exit()` após enviar a resposta.
     */
    public function importCSV(array $csvFile): never
    {
        // Obtém o caminho temporário do arquivo CSV enviado.
        $nomeTemporario = $csvFile['tmp_name'];

        // Verifica se o arquivo foi realmente enviado pelo formulário (evitando qualquer tipo de manipulação externa).
        if (!is_uploaded_file($nomeTemporario)) {
            // Se o arquivo não for válido, envia uma resposta com status 400 (erro de requisição).
            (new Response(
                success: false,
                message: 'Arquivo inválido.', // Mensagem indicando que o arquivo não foi enviado corretamente.
                httpCode: 400
            ))->send();
            exit(); // Finaliza a execução caso o arquivo seja inválido.
        }

        // Tenta abrir o arquivo CSV no modo de leitura.
        $ponteiroArquivo = fopen($nomeTemporario, "r");

        // Se o arquivo não puder ser aberto, envia uma resposta com status 500 (erro interno).
        if ($ponteiroArquivo === false) {
            (new Response(
                success: false,
                message: 'Não foi possível abrir o arquivo.',
                httpCode: 500
            ))->send();
            exit(); // Finaliza a execução caso o arquivo não possa ser aberto.
        }

        // Instancia a classe CargoDAO para manipular os cargos no banco de dados.
        $cargoDAO = new CargoDAO();
        // Arrays para armazenar cargos criados e não criados.
        $cargosCriados = [];
        $cargosNaoCriados = [];

        // Lê o arquivo CSV linha por linha.
        while (($linhaArquivo = fgetcsv($ponteiroArquivo, 1000, ",")) !== false) {
            // A função fgetcsv lê uma linha do arquivo e a converte em um array. Cada elemento do array é uma célula do CSV.

            // Agora, é necessário garantir que a codificação dos caracteres esteja correta (UTF-8).
            foreach ($linhaArquivo as &$campo) {
                // Verifica se a codificação do campo não é UTF-8 e converte se necessário.
                if (!mb_detect_encoding($campo, 'UTF-8', true)) {
                    // Converte o campo de ISO-8859-1 para UTF-8 se ele não for UTF-8.
                    $campo = mb_convert_encoding($campo, 'UTF-8', 'ISO-8859-1');
                }
            }

            // Garante que a linha tem pelo menos 2 colunas antes de tentar processá-la.
            if (count($linhaArquivo) < 2) {
                continue; // Pula linhas que não têm os dados necessários.
            }

            // Cria o objeto Cargo com os dados lidos do CSV.
            $cargo = new Cargo();
            // Configura o ID e o nome do cargo.
            $cargo->setIdCargo($linhaArquivo[0])
                ->setNomeCargo($linhaArquivo[1]);

            // Tenta inserir o cargo no banco de dados.
            $cargoCriado = $cargoDAO->create($cargo);

            // Verifica se o cargo foi inserido com sucesso.
            if ($cargoCriado == false) {
                // Se falhou, adiciona o cargo à lista de cargos não criados.
                $cargosNaoCriados[] = $cargo;
            } else {
                // Se deu certo, adiciona o cargo à lista de cargos criados.
                $cargosCriados[] = $cargo;
            }
        }

        // Fecha o arquivo após processar todas as linhas.
        fclose($ponteiroArquivo);

        // Envia a resposta final com os cargos criados e não criados.
        (new Response(
            success: true,
            message: 'Importação executada com sucesso.', // Mensagem indicando que a importação foi concluída.
            data: [
                "cargosCriados" => $cargosCriados, // Lista de cargos que foram inseridos com sucesso.
                "cargosNaoCriados" => $cargosNaoCriados, // Lista de cargos que falharam ao ser inseridos.
            ],
            httpCode: 200 // Código de sucesso (OK).
        ))->send();

        exit(); // Finaliza a execução após enviar a resposta.
    }


    /**
     * Controlador responsável por importar dados de cargos a partir de um arquivo JSON.
     *
     * O nome do método `importJson` segue a convenção de nomenclatura semântica, indicando que o formato de
     * entrada será JSON. Este método é utilizado para importar cargos de um arquivo JSON enviado pelo usuário,
     * processar os dados e armazená-los no banco de dados.
     *
     * O formato de entrada JSON esperado deve ser semelhante ao seguinte:
     *
     * {
     *     "cargos": [
     *         {
     *             "idCargo": 1,
     *             "nomeCargo": "Gerente"
     *         },
     *         {
     *             "idCargo": 2,
     *             "nomeCargo": "Assistente"
     *         }
     *     ]
     * }
     *
     * Onde o objeto `cargos` contém uma lista de cargos, e cada cargo tem os campos `idCargo` e `nomeCargo`.
     *
     * @param array $file O arquivo JSON enviado pelo formulário HTML para importação.
     * @return never O método não retorna valor, pois finaliza sua execução com `exit()` após enviar a resposta.
     */
    public function importJson(array $jsonFile): never
    {
        // Obtém o nome temporário do arquivo JSON enviado pelo formulário HTML
        $nomeTemporario = $jsonFile['tmp_name'];

        // Lê o conteúdo do arquivo JSON
        $conteudoArquivo = file_get_contents($nomeTemporario);

        // Decodifica o JSON para um objeto (não um array associativo)
        $dadosJson = json_decode($conteudoArquivo);

        // Verifica se houve erro ao decodificar o JSON
        if ($dadosJson === null) {
            (new Response(
                success: false,
                message: 'Erro ao decodificar o arquivo JSON',
                httpCode: 400
            ))->send();
            exit();
        }

        // Verifica se a chave 'cargos' existe no JSON
        if (!isset($dadosJson->cargos)) {
            (new Response(
                success: false,
                message: 'Dados de cargos não encontrados no JSON',
                httpCode: 400
            ))->send();
            exit();
        }

        // Instancia o CargoDAO para manipulação dos dados
        $cargoDAO = new CargoDAO();
        $cargosCriados = [];  // Array para armazenar os cargos criados com sucesso
        $cargosNaoCriados = [];  // Array para armazenar os cargos que não foram criados

        // Loop para processar cada cargo no JSON
        foreach ($dadosJson->cargos as $cargoNode) {
            // Cria um novo objeto da classe Cargo e define seus atributos
            $cargo = new Cargo();
            $cargo->setIdCargo(idCargo: (int) $cargoNode->idCargo)
                ->setNomeCargo(nomeCargo: (string) $cargoNode->nomeCargo);

            // Tenta criar o cargo no banco de dados utilizando o DAO
            $cargoCriado = $cargoDAO->create(cargo: $cargo);

            if ($cargoCriado == false) {
                $cargosNaoCriados[] = $cargo;
            } else {
                $cargosCriados[] = $cargo;
            }
        }

        // Envia resposta de sucesso contendo os cargos criados e os que não foram criados
        (new Response(
            success: true,
            message: 'Importação realizada com sucesso',
            data: [
                "cargosCriados" => $cargosCriados,
                "cargosNaoCriados" => $cargosNaoCriados,
            ],
            httpCode: 200
        ))->send();

        exit();  // Finaliza a execução após enviar a resposta
    }





}
