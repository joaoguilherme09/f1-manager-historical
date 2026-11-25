<?php

require_once "api/src/routes/Router.php"; // https://github.com/bramus/router
require_once "api/src/controllers/CargoControl.php";
require_once "api/src/middlewares/CargoMiddleware.php";

require_once "api/src/controllers/FuncionarioControl.php";
require_once "api/src/middlewares/FuncionarioMiddleware.php";

require_once "api/src/controllers/LoginControl.php";
require_once "api/src/middlewares/LoginMiddleware.php";
require_once "api/src/middlewares/JWTMiddlware.php";

/**
 * Classe [Roteador]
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
 * 
 */
class Roteador
{

    /**
     * Construtor da classe responsável por configurar o roteamento da aplicação.
     *
     * Este método é chamado automaticamente ao instanciar a classe. Ele realiza
     * três tarefas principais:
     *
     * 1. Cria uma instância do objeto `Router`, que será usado para mapear
     *    e gerenciar as rotas da aplicação.
     *
     * 2. Configura os cabeçalhos HTTP padrão da aplicação, como CORS (Cross-Origin
     *    Resource Sharing), tipo de conteúdo, entre outros.
     *
     * 3. Define as rotas que serão aceitas e tratadas pela aplicação, associando
     *    caminhos (URNs) a funções ou controladores específicos.
     *
     * Este padrão garante que a estrutura básica da API esteja pronta assim que a
     * classe for carregada, facilitando o uso e organização do sistema.
     */
    public function __construct(private Router $router = new Router())
    {
        // Cria uma nova instância do sistema de roteamento
        // Essa instância será usada para registrar e tratar rotas da aplicação
        $this->router = new Router();

        // Configura os cabeçalhos HTTP necessários para a API funcionar corretamente
        // Por exemplo: permitir requisições de diferentes domínios, definir tipo de conteúdo etc.
        $this->setupHeaders();

        // Registra todas as rotas que serão aceitas pela aplicação
        // Aqui são mapeadas URNs específicas para controladores e métodos que irão tratá-las
        $this->setupLoginRoutes();
        $this->setupCargoRoutesComToken();
        //$this->setupCargoRoutes();
        $this->setupFuncionarioRoutes();
        $this->setupBackupRoutes();
        $this->setup404Route();

    }

    private function setup404Route(): void
    {
        $this->router->set404(function (): void {
            header('Content-Type: application/json');
            (new Response(
                success: false,
                message: "Rota não encontrada",
                error: [
                    'code' => 'routing_error',  // Código de erro específico para este tipo de falha.
                    'message' => 'Rota não mapeada'  // Mensagem detalhada da exceção.
                ],
                httpCode: 404  // Código HTTP 404 - not found.
            ))->send();

        });
    }

    /**
     * Configura os cabeçalhos HTTP necessários para a aplicação.
     *
     * Esta função é responsável por configurar os cabeçalhos CORS (Cross-Origin Resource Sharing)
     * e outras definições relacionadas aos métodos HTTP e permissões de acesso da API.
     * 
     * O CORS permite que recursos da API sejam acessados a partir de diferentes origens (domínios),
     * o que é especialmente útil em aplicações front-end que fazem requisições para servidores diferentes.
     * 
     * Os cabeçalhos configurados incluem:
     * - Métodos permitidos (GET, POST, PUT, DELETE)
     * - Origem permitida (qualquer origem, usando "*")
     * - Cabeçalhos permitidos nas requisições (Content-Type, Authorization)
     */
    private function setupHeaders(): void
    {
        // Permite os métodos HTTP GET, POST, PUT e DELETE nas requisições para a API
        header(header: 'Access-Control-Allow-Methods: GET, POST, PUT, DELETE');

        // Permite requisições de qualquer origem (domínio)
        // O "*" significa que qualquer domínio pode acessar os recursos da API
        header(header: 'Access-Control-Allow-Origin: *');

        // Permite os cabeçalhos Content-Type (para especificar o tipo de conteúdo) e Authorization
        // (usado para enviar tokens de autenticação ou credenciais) nas requisições
        header(header: 'Access-Control-Allow-Headers: Content-Type, Authorization');
    }

    /**
     * Envia uma resposta de erro para o cliente e registra a exceção no log.
     *
     * Esta função é responsável por lidar com exceções e erros lançados durante o processamento
     * de requisições na aplicação. Ela registra a exceção no arquivo de log para análise posterior
     * e, em seguida, envia uma resposta HTTP ao cliente com um código de erro 500 (Erro Interno do Servidor).
     * 
     * O objetivo dessa função é fornecer uma maneira centralizada de lidar com erros na aplicação,
     * garantindo que, sempre que um erro ocorrer, ele seja registrado e uma resposta adequada seja enviada
     * ao cliente.
     *
     * Parâmetros:
     * @param Throwable  O lançamento de problema que foi lançada durante o processamento da requisição.
     * @param string $message A mensagem de erro personalizada a ser enviada na resposta para o cliente.
     *
     * Retorno:
     * A função não retorna nenhum valor, pois ela termina o processamento e envia a resposta com a função `exit()`.
     * Isso impede que o código continue sendo executado após o envio da resposta de erro.
     *
     * Fluxo de execução:
     * 1. Registra a exceção no log usando o Logger.
     * 2. Cria uma nova instância da classe Response com os detalhes do erro.
     * 3. Envia a resposta para o cliente.
     * 4. Encerra a execução do script com `exit()`, garantindo que o erro seja tratado imediatamente.
     */
    private function sendErrorResponse(Throwable $throwable, string $message): never
    {
        // Registra a exceção no arquivo de log usando a classe Logger.
        // Isso ajuda a manter um histórico dos erros que ocorreram na aplicação.
        Logger::Log(throwable: $throwable);

        // Cria uma nova resposta HTTP com os detalhes do erro.
        // A resposta inclui:
        // - success: false, indicando que a requisição falhou.
        // - message: uma mensagem personalizada de erro que pode ser exibida ao cliente.
        // - error: um array com o código e a mensagem do erro.
        // - httpCode: 500, indicando um erro interno no servidor.
        (new Response(
            success: false,
            message: $message,
            error: [
                'code' => $throwable->getCode(),  // Código de erro específico para este tipo de falha.
                'message' => $throwable->getMessage()  // Mensagem detalhada da exceção.
            ],
            httpCode: 500  // Código HTTP 500 - Erro Interno do Servidor.
        ))->send();

        // Encerra a execução do script para garantir que o fluxo não continue após o envio da resposta.
        exit();
    }


    private function setupLoginRoutes()
    {
        $this->router->post(pattern: '/logar', fn: function (): never {

            try {

                $requestBody = file_get_contents(filename: "php://input");

                $loginMiddleare = new LoginMiddleware();

                $stdLogin = $loginMiddleare->stringJsonToStdClass($requestBody);

                $loginMiddleare
                    ->isValidEmail($stdLogin->funcionario->email)
                    ->isvalidSenha($stdLogin->funcionario->senha);

                $LoginControl = new LoginControl();

                $LoginControl->autenticar($stdLogin);



            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento, envia uma resposta de erro para o cliente
                $this->sendErrorResponse(
                    throwable: $throwable,
                    message: 'Erro ao efetuar login'
                );
            }

            // Finaliza a execução do script após o envio da resposta (não continua a execução do código)
            exit();
        });
    }


    private function setupCargoRoutes(): void
    {
        // Rota para listar todos os cargos ou realizar paginação
        // Exemplo de endpoint: GET /cargos
        // Exemplo de endpoint com paginação: GET /cargos?page=1&limit=10
        // Fluxo de processamento:
        // 1. Roteador direciona para a rota
        // 2. Middleware valida parâmetros de página e limite
        // 3. Controle executa a lógica de negócios
        // 4. DAO (Data Access Object) interage com o banco de dados
        $this->router->get(pattern: '/cargos', fn: function (): never {
            try {
                // Obtém os parâmetros 'page' (página) e 'limit' (limite de registros) da query string (URN)
                // Cria uma instância do controlador de cargos para lidar com as operações de listagem
                $cargoControl = new CargoControl();

                // Verifica se os parâmetros de paginação foram fornecidos na query string
                if ((isset($_GET['page'])) && isset($_GET['limit'])) {
                    $page = $_GET['page'];   // 'page' define a página a ser exibida na listagem
                    $limit = $_GET['limit']; // 'limit' define a quantidade de registros por página

                    // Se os parâmetros de paginação foram fornecidos, valida-os com o middleware
                    (new CargoMiddleware())
                        ->isValidPage(page: $page) // Valida se o número da página é válido
                        ->isValidLimit(limit: $limit); // Valida se o limite de registros é válido

                    // Chama o método do controlador para listar os cargos com paginação
                    $cargoControl->listPaginated(page: $page, limit: $limit);
                } else {
                    // Se os parâmetros de paginação não forem fornecidos, chama o método para listar todos os cargos
                    $cargoControl->index();
                }
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento, envia uma resposta de erro para o cliente
                $this->sendErrorResponse(
                    throwable: $throwable,
                    message: 'Erro na seleção de dados'
                );
            }

            // Finaliza a execução do script após o envio da resposta (não continua a execução do código)
            exit();
        });

        // Rota para buscar um cargo específico pelo ID
        // Exemplo de endpoint: GET /cargos/123
        // Fluxo de processamento:
        // 1. Roteador direciona a requisição para a rota com o ID do cargo
        // 2. Middleware valida o ID fornecido
        // 3. Controle busca e exibe os dados do cargo no banco de dados
        // 4. DAO (Data Access Object) interage com o banco de dados para recuperar os dados
        $this->router->get(pattern: "/cargos/(\d+)", fn: function ($idCargo): never {
            try {
                // Valida o ID do cargo fornecido na URN utilizando o middleware
                // O middleware assegura que o ID seja válido e corresponde a um formato esperado
                $cargoMiddleware = new CargoMiddleware();
                $cargoMiddleware
                    ->isValidId(idCargo: $idCargo); // Valida se o ID do cargo é válido

                // Cria uma instância do controlador de cargos e chama o método para exibir os dados do cargo
                // O método 'show' busca os detalhes do cargo baseado no ID fornecido
                $cargoControl = new CargoControl();
                $cargoControl->show(idCargo: $idCargo); // Exibe os dados do cargo com o ID especificado

            } catch (Throwable $throwable) {
                // Caso ocorra um erro, como um ID inválido ou problemas de banco de dados,
                // envia uma resposta de erro para o cliente
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada
                    message: 'Erro na seleção de dados' // Mensagem de erro informando falha na seleção dos dados
                );
            }

            // Finaliza a execução do script após o envio da resposta (não prossegue com outras execuções)
            exit();
        });

        // Rota para criar um novo cargo
        // Endpoint de exemplo: POST /cargos
        // Exemplo de corpo da requisição: {"cargo": {"nomeCargo": "Analista de Sistemas"}}
        // Fluxo de processamento:
        // 1. Roteador direciona a requisição POST para a rota '/cargos'
        // 2. Middleware processa e valida os dados enviados no corpo da requisição
        // 3. Controlador armazena o novo cargo no banco de dados
        // 4. DAO (Data Access Object) interage com o banco para inserir o novo cargo
        $this->router->post(pattern: "/cargos", fn: function (): never {
            try {
                // Obtém o corpo da requisição enviado em formato JSON
                // A função 'file_get_contents' é utilizada para ler os dados enviados pela requisição
                // que são acessados a partir do 'php://input', um fluxo de entrada para dados brutos.
                $requestBody = file_get_contents(filename: "php://input");

                // Cria uma instância do middleware, responsável por validar e processar os dados da requisição
                // O middleware lida com a conversão e validação dos dados recebidos.
                $cargoMiddleware = new CargoMiddleware();

                // Converte a string JSON recebida para um objeto padrão (StdClass),
                // permitindo que os dados sejam manipulados de maneira simples no código.
                $stdCargo = $cargoMiddleware->stringJsonToStdClass(requestBody: $requestBody);

                // Valida o nome do cargo recebido na requisição:
                // - Verifica se o nome do cargo é válido de acordo com as regras definidas no middleware.
                // - Verifica se já existe um cargo com o mesmo nome no banco de dados.
                $cargoMiddleware
                    ->isValidNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo) // Valida o nome do cargo
                    ->hasNotCargoByName(nomeCargo: $stdCargo->cargo->nomeCargo); // Verifica se o cargo já existe no banco

                // Após as validações, o controlador é chamado para armazenar o novo cargo no banco de dados
                // O método 'store' do controlador é responsável por realizar a operação de inserção do cargo.
                $cargoControl = new CargoControl();
                $cargoControl->store(stdCargo: $stdCargo); // Armazena o novo cargo no banco de dados

                // Finaliza a execução do script, encerrando a requisição após o processamento.
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento, por exemplo, erro de validação
                // ou falha ao armazenar os dados, o sistema captura a exceção e envia uma resposta de erro.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para tratamento de erro
                    message: 'Erro ao inserir um novo cargo' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada.
                exit();
            }
            // Finaliza a execução do script após a resposta ser enviada, não permitindo a execução de mais código.
        });


        // Rota para atualizar um cargo existente
        // Endpoint de exemplo: PUT /cargos/123
        // Exemplo de corpo da requisição: {"cargo": {"nomeCargo": "Gerente de TI"}}
        // Fluxo de processamento:
        // 1. Roteador direciona a requisição PUT para a rota '/cargos/{id}'
        // 2. Middleware processa e valida os dados enviados no corpo da requisição e o ID do cargo
        // 3. Controlador realiza a atualização do cargo no banco de dados
        // 4. DAO (Data Access Object) interage com o banco para realizar a atualização do cargo
        $this->router->put(pattern: "/cargos/(\d+)", fn: function ($id): never {
            try {
                // Obtém o corpo da requisição enviado em formato JSON
                // A função 'file_get_contents' é utilizada para ler os dados enviados pela requisição
                // que são acessados a partir do 'php://input', um fluxo de entrada para dados brutos.
                $requestBody = file_get_contents(filename: "php://input");

                // Cria uma instância do middleware, responsável por validar e processar os dados da requisição
                // O middleware lida com a conversão e validação dos dados recebidos.
                $cargoMiddleware = new CargoMiddleware();

                // Converte a string JSON recebida para um objeto padrão (StdClass),
                // permitindo que os dados sejam manipulados de maneira simples no código.
                $stdCargo = $cargoMiddleware->stringJsonToStdClass(requestBody: $requestBody);

                // Valida o ID do cargo, o nome do cargo e verifica se o cargo com o nome já existe:
                // - Valida o ID do cargo para garantir que ele seja um identificador válido.
                // - Valida o nome do cargo, verificando se ele atende aos critérios definidos.
                // - Verifica se já existe um cargo com o mesmo nome no banco de dados.
                $cargoMiddleware
                    ->isValidId(idCargo: $id) // Valida o ID do cargo
                    ->isValidNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo) // Valida o nome do cargo
                    ->hasNotCargoByName(nomeCargo: $stdCargo->cargo->nomeCargo); // Verifica se o cargo já existe no banco

                // Após as validações, atribui o ID do cargo ao objeto para garantir que o cargo correto seja atualizado
                // O ID é essencial para localizar o cargo no banco de dados e realizar a atualização.
                $stdCargo->cargo->idCargo = $id;

                // O controlador é chamado para atualizar o cargo no banco de dados
                // O método 'edit' do controlador é responsável por realizar a operação de atualização.
                $cargoControl = new CargoControl();
                $cargoControl->edit(stdCargo: $stdCargo); // Atualiza o cargo no banco de dados

                // Finaliza a execução do script, encerrando a requisição após o processamento.
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento, por exemplo, erro de validação
                // ou falha ao atualizar os dados, o sistema captura a exceção e envia uma resposta de erro.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para tratamento de erro
                    message: 'Erro na atualização dos dados' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada.
                exit();
            }
            // Finaliza a execução do script após a resposta ser enviada, não permitindo a execução de mais código.
        });


        // Rota para excluir um cargo específico pelo ID
        // Endpoint de exemplo: DELETE /cargos/123
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição DELETE para a rota '/cargos/{id}'
        // 2. Middleware valida o ID do cargo a ser excluído
        // 3. Controlador chama a função de exclusão no banco de dados
        // 4. DAO (Data Access Object) interage com o banco de dados para realizar a exclusão do cargo
        $this->router->delete(pattern: "/cargos/(\d+)", fn: function ($idCargo): never {
            try {
                // Valida o ID do cargo a ser excluído
                // O middleware é responsável por garantir que o ID fornecido seja válido
                // O método 'isValidId' verifica se o ID é numérico e adequado para ser utilizado na exclusão
                $cargoMiddleware = new CargoMiddleware();
                $cargoMiddleware->isValidId(idCargo: $idCargo);

                // Após a validação do ID, o controlador é chamado para excluir o cargo no banco de dados
                // O método 'destroy' é responsável por realizar a exclusão do cargo com o ID fornecido
                $cargoControl = new CargoControl();
                $cargoControl->destroy(idCargo: $idCargo); // Realiza a exclusão do cargo no banco de dados

                // A execução do script é finalizada, encerrando o processo após a exclusão
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento (ex: erro de validação ou falha ao excluir no banco),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exclusão de dados' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });


        // Rota para exportar cargos em formato CSV
        // Endpoint de exemplo: GET /cargos/exportar/csv
        // Esta rota permite exportar os dados dos cargos em formato CSV para o cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição GET para a rota '/cargos/exportar/csv'
        // 2. O controlador é chamado para gerar e exportar os dados dos cargos para um arquivo CSV
        // 3. O DAO (Data Access Object) interage com o banco de dados para obter os dados dos cargos
        // 4. O CSV gerado é enviado como resposta para o cliente
        $this->router->get(pattern: "/cargos/exportar/csv", fn: function (): never {
            try {
                // Chama o método do controlador para exportar os dados dos cargos para um arquivo CSV
                // O método 'exportCSV' do controlador 'CargoControl' é responsável por gerar o arquivo CSV
                // contendo os dados de todos os cargos cadastrados no banco de dados
                (new CargoControl())->exportCSV(); // Gera o arquivo CSV e envia a resposta ao cliente

                // Finaliza a execução do script após a exportação ser realizada e a resposta enviada
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processo de exportação (ex: falha ao gerar o CSV),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exportação CSV' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });

        // Rota para exportar cargos em formato JSON
        // Endpoint de exemplo: GET /cargos/exportar/json
        // Esta rota permite exportar os dados dos cargos em formato JSON para o cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição GET para a rota '/cargos/exportar/json'
        // 2. O controlador é chamado para gerar e exportar os dados dos cargos para um arquivo JSON
        // 3. O DAO (Data Access Object) interage com o banco de dados para obter os dados dos cargos
        // 4. O JSON gerado é enviado como resposta para o cliente
        $this->router->get(pattern: "/cargos/exportar/json", fn: function (): never {
            try {
                // Chama o método do controlador para exportar os dados dos cargos para um arquivo JSON
                // O método 'exportJSON' do controlador 'CargoControl' é responsável por gerar o arquivo JSON
                // contendo os dados de todos os cargos cadastrados no banco de dados
                (new CargoControl())->exportJSON(); // Gera o arquivo JSON e envia a resposta ao cliente

                // Finaliza a execução do script após a exportação ser realizada e a resposta enviada
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processo de exportação (ex: falha ao gerar o JSON),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exportação JSON' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });
        // Rota para exportar cargos em formato XML
        // Endpoint de exemplo: GET /cargos/exportar/xml
        // Esta rota permite exportar os dados dos cargos em formato XML para o cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição GET para a rota '/cargos/exportar/xml'
        // 2. O controlador é chamado para gerar e exportar os dados dos cargos para um arquivo XML
        // 3. O DAO (Data Access Object) interage com o banco de dados para obter os dados dos cargos
        // 4. O XML gerado é enviado como resposta para o cliente
        $this->router->get(pattern: "/cargos/exportar/xml", fn: function (): never {
            try {
                // Chama o método do controlador para exportar os dados dos cargos para um arquivo XML
                // O método 'exportXML' do controlador 'CargoControl' é responsável por gerar o arquivo XML
                // contendo os dados de todos os cargos cadastrados no banco de dados
                (new CargoControl())->exportXML(); // Gera o arquivo XML e envia a resposta ao cliente

                // Finaliza a execução do script após a exportação ser realizada e a resposta enviada
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processo de exportação (ex: falha ao gerar o XML),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exportação XML' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });

        // Rota para importar cargos a partir de um arquivo CSV
        // Endpoint de exemplo: POST /cargos/importar/csv
        // Esta rota permite importar dados de cargos a partir de um arquivo CSV enviado pelo cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição POST para a rota '/cargos/importar/csv'
        // 2. O controlador é chamado para processar o arquivo CSV e importar os dados dos cargos
        // 3. O arquivo CSV é enviado pelo cliente via $_FILES['csv']
        // 4. O controlador interage com o DAO para inserir os dados no banco de dados
        $this->router->post(pattern: "/cargos/importar/csv", fn: function (): never {
            // Chama o método do controlador para importar os cargos a partir do arquivo CSV
            // O método 'importCSV' do controlador 'CargoControl' é responsável por processar o arquivo CSV
            // e inserir os dados dos cargos no banco de dados
            $controle = new CargoControl();
            $controle->importCSV(csvFile: $_FILES['csv']); // Processa e importa os dados do arquivo CSV

            // Finaliza a execução do script após a importação ser realizada
            exit();
        });




        // Rota para importar cargos a partir de um arquivo JSON
        // Endpoint de exemplo: POST /cargos/importar/json
        // Esta rota permite importar dados de cargos a partir de um arquivo JSON enviado pelo cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição POST para a rota '/cargos/importar/json'
        // 2. O controlador é chamado para processar o arquivo JSON e importar os dados dos cargos
        // 3. O arquivo JSON é enviado pelo cliente via $_FILES['json']
        // 4. O controlador interage com o DAO para inserir os dados no banco de dados
        $this->router->post(pattern: "/cargos/importar/json", fn: function (): never {
            // Cria uma instância do controlador para lidar com a importação dos cargos
            $controle = new CargoControl();

            // Chama o método do controlador para importar os cargos a partir do arquivo JSON
            // O método 'importJson' do controlador 'CargoControl' é responsável por processar o arquivo JSON
            // e inserir os dados dos cargos no banco de dados
            $controle->importJson(jsonFile: $_FILES['json']); // Processa e importa os dados do arquivo JSON

            // Finaliza a execução do script após a importação ser realizada
            exit();
        });

        // Rota para importar cargos a partir de um arquivo XML
        // Endpoint de exemplo: POST /cargos/importar/xml
        // Esta rota permite importar dados de cargos a partir de um arquivo XML enviado pelo cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição POST para a rota '/cargos/importar/xml'
        // 2. O controlador é chamado para processar o arquivo XML e importar os dados dos cargos
        // 3. O arquivo XML é enviado pelo cliente via $_FILES['xml']
        // 4. O controlador interage com o DAO para inserir os dados no banco de dados
        $this->router->post(pattern: "/cargos/importar/xml", fn: function (): never {
            // Cria uma instância do controlador para lidar com a importação dos cargos
            $controle = new CargoControl();

            // Chama o método do controlador para importar os cargos a partir do arquivo XML
            // O método 'importXML' do controlador 'CargoControl' é responsável por processar o arquivo XML
            // e inserir os dados dos cargos no banco de dados
            $controle->importXML(xmlFile: $_FILES['xml']); // Processa e importa os dados do arquivo XML

            // Finaliza a execução do script após a importação ser realizada
            exit();
        });


    }

    private function setupFuncionarioRoutes(): void
    {
        $this->router->get(pattern: "/funcionarios", fn: function (): never {
            (new FuncionarioControl())->index();
        });

        // Define uma rota para a obtenção de um funcionário específico pelo ID
        $this->router->get(pattern: "/funcionarios/(\d+)", fn: function ($idFuncionario): never {
            (new FuncionarioControl())->controleFuncionarioReadById(idFuncionario: $idFuncionario);
        });

        // Define uma rota para a criação de um novo funcionário
        $this->router->post(pattern: "/funcionarios", fn: function (): never {

            try {
                $requestBody = file_get_contents(filename: "php://input");

                $funcionarioMiddlware = new FuncionarioMiddleware();

                $stdFuncionario = $funcionarioMiddlware->stringJsonToStdClass(requestBody: $requestBody);

                $funcionarioMiddlware
                    ->isValidNomeFuncionario(nomeFuncionario: $stdFuncionario->funcionario->nomeFuncionario)
                    ->isValidEmail(email: $stdFuncionario->funcionario->email)
                    ->isValidSenha(senha: $stdFuncionario->funcionario->senha)
                    ->isValidRecebeValeTransporte(recebeValeTransporte: $stdFuncionario->funcionario->recebeValeTransporte)
                    ->hasNotFuncionarioByEmail(email: $stdFuncionario->funcionario->email);

                //->hasNotFuncionarioByEmail($email)
                $cargoMiddlware = new CargoMiddleware();
                $cargoMiddlware
                    ->isValidId(idCargo: $stdFuncionario->funcionario->cargo->idCargo)
                    ->hasCargoById(idCargo: $stdFuncionario->funcionario->cargo->idCargo);

                $funcionarioControl = new FuncionarioControl();
                $funcionarioControl->store(stdFuncionario: $stdFuncionario);
                //echo "recebeu o texto json:  $requestBody";
            } catch (Throwable $throwable) {
                $this->sendErrorResponse(throwable: $throwable, message: 'Erro na seleção de Cargos');
            }
            exit();
        });

        // Define uma rota para a atualização de um funcionário existente pelo ID
        $this->router->put(pattern: "/funcionarios/(\d+)", fn: function (int $idFuncionario): never {
            // Requer o arquivo de controle responsável por atualizar um funcionário pelo ID
            try {
                $requestBody = file_get_contents(filename: "php://input");
                $funcionarioMiddlware = new FuncionarioMiddleware();

                $stdFuncionario = $funcionarioMiddlware->stringJsonToStdClass(requestBody: $requestBody);

                $funcionarioMiddlware
                    ->isValidNomeFuncionario(nomeFuncionario: $stdFuncionario->funcionario->nomeFuncionario)
                    ->isValidEmail(email: $stdFuncionario->funcionario->email)
                    ->isValidSenha(senha: $stdFuncionario->funcionario->senha)
                    ->isValidRecebeValeTransporte(recebeValeTransporte: $stdFuncionario->funcionario->recebeValeTransporte)
                    ->isValidId(idFuncionario: $idFuncionario);

                $stdFuncionario->funcionario->idFuncionario = $idFuncionario;

                $funcionarioControl = new FuncionarioControl();

                $funcionarioControl->edit(stdFuncionario: $stdFuncionario);
            } catch (Throwable $throwable) {
                $this->sendErrorResponse(throwable: $throwable, message: 'Erro na atualização do Cargo');
            }
            exit();
        });

        // Define uma rota para a exclusão de um funcionário existente pelo ID
        $this->router->delete(pattern: "/funcionarios/(\d+)", fn: function (int $idFuncionario): never {
            // Requer o arquivo de controle responsável por excluir um funcionário pelo ID
            try {
                $funcionarioMiddlware = new FuncionarioMiddleware();
                $funcionarioMiddlware->isValidId(idFuncionario: $idFuncionario);
                $funcionarioControl = new FuncionarioControl();
                $funcionarioControl->destroy($idFuncionario);
                /*

                                 $cargoMiddlwaware = new CargoMiddleware();
                $cargoMiddlwaware->isValidId(idCargo: $idCargo);
                $cargoControl = new CargoControl();
                $cargoControl->destroy(idCargo: $idCargo);

                 */
            } catch (Throwable $throwable) {
                $this->sendErrorResponse(throwable: $throwable, message: 'Erro na atualização do Cargo');
            }
            exit();
        });

        // Define uma rota para enviar um arquivo CSV para cadastrar todos os cargos
        $this->router->post(pattern: "/funcionarios/csv", fn: function (): never {
            // Requer o arquivo de controle responsável por processar o arquivo CSV e cadastrar os cargos

            exit();
        });
    }

    /**
     * Configura as rotas da aplicação com validação JWT.
     *
     */
    private function setupCargoRoutesComToken(): void
    {

        $this->router->get(pattern: '/cargos', fn: function (): never {
            try {


                $tokenMiddleware = new JWTMiddlware();
                //Middleware que valida o token
                $claims = $tokenMiddleware->isValidToken();

                $cargoControl = new CargoControl();

                if ((isset($_GET['page'])) && isset($_GET['limit'])) {
                    $page = $_GET['page'];
                    $limit = $_GET['limit'];


                    (new CargoMiddleware())
                        ->isValidPage(page: $page)
                        ->isValidLimit(limit: $limit);


                    $cargoControl->listPaginated(page: $page, limit: $limit);
                } else {

                    $cargoControl->index();
                }
            } catch (Throwable $throwable) {

                $this->sendErrorResponse(
                    throwable: $throwable,
                    message: 'Erro na seleção de dados'
                );
            }


            exit();
        });


        $this->router->get(pattern: "/cargos/(\d+)", fn: function ($idCargo): never {
            try {

                $tokenMiddleware = new JWTMiddlware();
                $claims = $tokenMiddleware->isValidToken();

                $cargoMiddleware = new CargoMiddleware();
                $cargoMiddleware
                    ->isValidId(idCargo: $idCargo);


                $cargoControl = new CargoControl();
                $cargoControl->show(idCargo: $idCargo);

            } catch (Throwable $throwable) {

                $this->sendErrorResponse(
                    throwable: $throwable,
                    message: 'Erro na seleção de dados'
                );
            }

            exit();
        });

        // Rota para criar um novo cargo
        // Endpoint de exemplo: POST /cargos
        // Exemplo de corpo da requisição: {"cargo": {"nomeCargo": "Analista de Sistemas"}}
        // Fluxo de processamento:
        // 1. Roteador direciona a requisição POST para a rota '/cargos'
        // 2. Middleware processa e valida os dados enviados no corpo da requisição
        // 3. Controlador armazena o novo cargo no banco de dados
        // 4. DAO (Data Access Object) interage com o banco para inserir o novo cargo
        $this->router->post(pattern: "/cargos", fn: function (): never {
            try {
                $tokenMiddleware = new JWTMiddlware();
                $claims = $tokenMiddleware->isValidToken();

                //verifica se o token possui o claim publica role igual a administrador
                if ($claims->public->role == "Administrador") {
                    $requestBody = file_get_contents(filename: "php://input");
                    $cargoMiddleware = new CargoMiddleware();
                    $stdCargo = $cargoMiddleware->stringJsonToStdClass(requestBody: $requestBody);
                    $cargoMiddleware
                        ->isValidNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo) // Valida o nome do cargo
                        ->hasNotCargoByName(nomeCargo: $stdCargo->cargo->nomeCargo); // Verifica se o cargo já existe no banco
                    $cargoControl = new CargoControl();
                    $cargoControl->store(stdCargo: $stdCargo);

                    exit();
                } else {
                    (new Response(
                        success: false,
                        message: 'Você não possui autorização para executar a operação',
                        error: [
                            'codigoError' => 'validation_error',
                            'message' => 'Credencial de acesso inválida',
                        ],
                        httpCode: 401
                    ))->send();
                    exit();
                }
            } catch (Throwable $throwable) {

                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para tratamento de erro
                    message: 'Erro ao inserir um novo cargo' // Mensagem explicativa do erro ocorrido
                );

                exit();
            }
        });


        // Rota para atualizar um cargo existente
        // Endpoint de exemplo: PUT /cargos/123
        // Exemplo de corpo da requisição: {"cargo": {"nomeCargo": "Gerente de TI"}}
        // Fluxo de processamento:
        // 1. Roteador direciona a requisição PUT para a rota '/cargos/{id}'
        // 2. Middleware processa e valida os dados enviados no corpo da requisição e o ID do cargo
        // 3. Controlador realiza a atualização do cargo no banco de dados
        // 4. DAO (Data Access Object) interage com o banco para realizar a atualização do cargo
        $this->router->put(pattern: "/cargos/(\d+)", fn: function ($id): never {
            try {
                // Obtém o corpo da requisição enviado em formato JSON
                // A função 'file_get_contents' é utilizada para ler os dados enviados pela requisição
                // que são acessados a partir do 'php://input', um fluxo de entrada para dados brutos.
                $requestBody = file_get_contents(filename: "php://input");

                // Cria uma instância do middleware, responsável por validar e processar os dados da requisição
                // O middleware lida com a conversão e validação dos dados recebidos.
                $cargoMiddleware = new CargoMiddleware();

                // Converte a string JSON recebida para um objeto padrão (StdClass),
                // permitindo que os dados sejam manipulados de maneira simples no código.
                $stdCargo = $cargoMiddleware->stringJsonToStdClass(requestBody: $requestBody);

                // Valida o ID do cargo, o nome do cargo e verifica se o cargo com o nome já existe:
                // - Valida o ID do cargo para garantir que ele seja um identificador válido.
                // - Valida o nome do cargo, verificando se ele atende aos critérios definidos.
                // - Verifica se já existe um cargo com o mesmo nome no banco de dados.
                $cargoMiddleware
                    ->isValidId(idCargo: $id) // Valida o ID do cargo
                    ->isValidNomeCargo(nomeCargo: $stdCargo->cargo->nomeCargo) // Valida o nome do cargo
                    ->hasNotCargoByName(nomeCargo: $stdCargo->cargo->nomeCargo); // Verifica se o cargo já existe no banco

                // Após as validações, atribui o ID do cargo ao objeto para garantir que o cargo correto seja atualizado
                // O ID é essencial para localizar o cargo no banco de dados e realizar a atualização.
                $stdCargo->cargo->idCargo = $id;

                // O controlador é chamado para atualizar o cargo no banco de dados
                // O método 'edit' do controlador é responsável por realizar a operação de atualização.
                $cargoControl = new CargoControl();
                $cargoControl->edit(stdCargo: $stdCargo); // Atualiza o cargo no banco de dados

                // Finaliza a execução do script, encerrando a requisição após o processamento.
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento, por exemplo, erro de validação
                // ou falha ao atualizar os dados, o sistema captura a exceção e envia uma resposta de erro.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para tratamento de erro
                    message: 'Erro na atualização dos dados' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada.
                exit();
            }
            // Finaliza a execução do script após a resposta ser enviada, não permitindo a execução de mais código.
        });


        // Rota para excluir um cargo específico pelo ID
        // Endpoint de exemplo: DELETE /cargos/123
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição DELETE para a rota '/cargos/{id}'
        // 2. Middleware valida o ID do cargo a ser excluído
        // 3. Controlador chama a função de exclusão no banco de dados
        // 4. DAO (Data Access Object) interage com o banco de dados para realizar a exclusão do cargo
        $this->router->delete(pattern: "/cargos/(\d+)", fn: function ($idCargo): never {
            try {
                // Valida o ID do cargo a ser excluído
                // O middleware é responsável por garantir que o ID fornecido seja válido
                // O método 'isValidId' verifica se o ID é numérico e adequado para ser utilizado na exclusão
                $cargoMiddleware = new CargoMiddleware();
                $cargoMiddleware->isValidId(idCargo: $idCargo);

                // Após a validação do ID, o controlador é chamado para excluir o cargo no banco de dados
                // O método 'destroy' é responsável por realizar a exclusão do cargo com o ID fornecido
                $cargoControl = new CargoControl();
                $cargoControl->destroy(idCargo: $idCargo); // Realiza a exclusão do cargo no banco de dados

                // A execução do script é finalizada, encerrando o processo após a exclusão
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processamento (ex: erro de validação ou falha ao excluir no banco),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exclusão de dados' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });


        // Rota para exportar cargos em formato CSV
        // Endpoint de exemplo: GET /cargos/exportar/csv
        // Esta rota permite exportar os dados dos cargos em formato CSV para o cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição GET para a rota '/cargos/exportar/csv'
        // 2. O controlador é chamado para gerar e exportar os dados dos cargos para um arquivo CSV
        // 3. O DAO (Data Access Object) interage com o banco de dados para obter os dados dos cargos
        // 4. O CSV gerado é enviado como resposta para o cliente
        $this->router->get(pattern: "/cargos/exportar/csv", fn: function (): never {
            try {
                // Chama o método do controlador para exportar os dados dos cargos para um arquivo CSV
                // O método 'exportCSV' do controlador 'CargoControl' é responsável por gerar o arquivo CSV
                // contendo os dados de todos os cargos cadastrados no banco de dados
                (new CargoControl())->exportCSV(); // Gera o arquivo CSV e envia a resposta ao cliente

                // Finaliza a execução do script após a exportação ser realizada e a resposta enviada
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processo de exportação (ex: falha ao gerar o CSV),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exportação CSV' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });

        // Rota para exportar cargos em formato JSON
        // Endpoint de exemplo: GET /cargos/exportar/json
        // Esta rota permite exportar os dados dos cargos em formato JSON para o cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição GET para a rota '/cargos/exportar/json'
        // 2. O controlador é chamado para gerar e exportar os dados dos cargos para um arquivo JSON
        // 3. O DAO (Data Access Object) interage com o banco de dados para obter os dados dos cargos
        // 4. O JSON gerado é enviado como resposta para o cliente
        $this->router->get(pattern: "/cargos/exportar/json", fn: function (): never {
            try {
                // Chama o método do controlador para exportar os dados dos cargos para um arquivo JSON
                // O método 'exportJSON' do controlador 'CargoControl' é responsável por gerar o arquivo JSON
                // contendo os dados de todos os cargos cadastrados no banco de dados
                (new CargoControl())->exportJSON(); // Gera o arquivo JSON e envia a resposta ao cliente

                // Finaliza a execução do script após a exportação ser realizada e a resposta enviada
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processo de exportação (ex: falha ao gerar o JSON),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exportação JSON' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });
        // Rota para exportar cargos em formato XML
        // Endpoint de exemplo: GET /cargos/exportar/xml
        // Esta rota permite exportar os dados dos cargos em formato XML para o cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição GET para a rota '/cargos/exportar/xml'
        // 2. O controlador é chamado para gerar e exportar os dados dos cargos para um arquivo XML
        // 3. O DAO (Data Access Object) interage com o banco de dados para obter os dados dos cargos
        // 4. O XML gerado é enviado como resposta para o cliente
        $this->router->get(pattern: "/cargos/exportar/xml", fn: function (): never {
            try {
                // Chama o método do controlador para exportar os dados dos cargos para um arquivo XML
                // O método 'exportXML' do controlador 'CargoControl' é responsável por gerar o arquivo XML
                // contendo os dados de todos os cargos cadastrados no banco de dados
                (new CargoControl())->exportXML(); // Gera o arquivo XML e envia a resposta ao cliente

                // Finaliza a execução do script após a exportação ser realizada e a resposta enviada
                exit();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro durante o processo de exportação (ex: falha ao gerar o XML),
                // a exceção é capturada e uma resposta de erro é enviada ao cliente.
                $this->sendErrorResponse(
                    throwable: $throwable, // Passa a exceção gerada para o tratamento de erro
                    message: 'Erro na exportação XML' // Mensagem explicativa do erro ocorrido
                );

                // Finaliza a execução do script após o erro ser tratado e a resposta enviada
                exit();
            }
            // A execução é finalizada aqui, após a resposta ser enviada.
        });

        // Rota para importar cargos a partir de um arquivo CSV
        // Endpoint de exemplo: POST /cargos/importar/csv
        // Esta rota permite importar dados de cargos a partir de um arquivo CSV enviado pelo cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição POST para a rota '/cargos/importar/csv'
        // 2. O controlador é chamado para processar o arquivo CSV e importar os dados dos cargos
        // 3. O arquivo CSV é enviado pelo cliente via $_FILES['csv']
        // 4. O controlador interage com o DAO para inserir os dados no banco de dados
        $this->router->post(pattern: "/cargos/importar/csv", fn: function (): never {
            // Chama o método do controlador para importar os cargos a partir do arquivo CSV
            // O método 'importCSV' do controlador 'CargoControl' é responsável por processar o arquivo CSV
            // e inserir os dados dos cargos no banco de dados
            $controle = new CargoControl();
            $controle->importCSV(csvFile: $_FILES['csv']); // Processa e importa os dados do arquivo CSV

            // Finaliza a execução do script após a importação ser realizada
            exit();
        });




        // Rota para importar cargos a partir de um arquivo JSON
        // Endpoint de exemplo: POST /cargos/importar/json
        // Esta rota permite importar dados de cargos a partir de um arquivo JSON enviado pelo cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição POST para a rota '/cargos/importar/json'
        // 2. O controlador é chamado para processar o arquivo JSON e importar os dados dos cargos
        // 3. O arquivo JSON é enviado pelo cliente via $_FILES['json']
        // 4. O controlador interage com o DAO para inserir os dados no banco de dados
        $this->router->post(pattern: "/cargos/importar/json", fn: function (): never {
            // Cria uma instância do controlador para lidar com a importação dos cargos
            $controle = new CargoControl();

            // Chama o método do controlador para importar os cargos a partir do arquivo JSON
            // O método 'importJson' do controlador 'CargoControl' é responsável por processar o arquivo JSON
            // e inserir os dados dos cargos no banco de dados
            $controle->importJson(jsonFile: $_FILES['json']); // Processa e importa os dados do arquivo JSON

            // Finaliza a execução do script após a importação ser realizada
            exit();
        });

        // Rota para importar cargos a partir de um arquivo XML
        // Endpoint de exemplo: POST /cargos/importar/xml
        // Esta rota permite importar dados de cargos a partir de um arquivo XML enviado pelo cliente.
        // Fluxo de processamento:
        // 1. O roteador direciona a requisição POST para a rota '/cargos/importar/xml'
        // 2. O controlador é chamado para processar o arquivo XML e importar os dados dos cargos
        // 3. O arquivo XML é enviado pelo cliente via $_FILES['xml']
        // 4. O controlador interage com o DAO para inserir os dados no banco de dados
        $this->router->post(pattern: "/cargos/importar/xml", fn: function (): never {
            // Cria uma instância do controlador para lidar com a importação dos cargos
            $controle = new CargoControl();

            // Chama o método do controlador para importar os cargos a partir do arquivo XML
            // O método 'importXML' do controlador 'CargoControl' é responsável por processar o arquivo XML
            // e inserir os dados dos cargos no banco de dados
            $controle->importXML(xmlFile: $_FILES['xml']); // Processa e importa os dados do arquivo XML

            // Finaliza a execução do script após a importação ser realizada
            exit();
        });


    }




    private function setupBackupRoutes(): void
    {
        // Rota para listar todos os cargos ou realizar paginação
        // Endpoint de exemplo: GET /cargos?page=1&limit=10
        $this->router->get(pattern: '/backup', fn: function (): never {
            try {
                require_once "api/src/db/Database.php";
                Database::backup();
            } catch (Throwable $throwable) {
                // Caso ocorra um erro, chama a função para enviar uma resposta de erro ao cliente
                $this->sendErrorResponse(throwable: $throwable, message: 'Erro na seleção de dados');
            }
            // Finaliza a execução do script após a resposta ser enviada
            exit();
        });




    }


    /**
     * Inicia o roteador e executa o processamento da requisição.
     *
     * Este método é responsável por iniciar o processo de roteamento das requisições HTTP, 
     * acionando o roteador configurado e fazendo com que ele trate a requisição atual. 
     * Ele garante que as rotas definidas sejam executadas corretamente com base na URN da requisição.
     * 
     * Exemplos de operação:
     * - O método `run()` do roteador é chamado, o que permite que o framework ou sistema processe
     *   as rotas configuradas e as ações correspondentes.
     * - Após a execução deste método, a requisição é tratada, uma resposta é gerada e enviada ao cliente.
     */
    public function start(): void
    {
        // Executa o roteador para processar a requisição e buscar a rota correspondente
        $this->router->run();
    }
}
