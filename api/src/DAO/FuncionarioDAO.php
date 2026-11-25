<?php
require_once "api/src/models/Cargo.php";
require_once "api/src/db/Database.php";
require_once "api/src/utils/Logger.php";
/**
 * Classe [FuncionarioDAO]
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

class FuncionarioDAO
{

    /**
     * Método responsável por inserir um novo funcionário no banco de dados, com ou sem ID previamente definido.
     *
     * Este método verifica se o objeto `Funcionario` fornecido possui um `idFuncionario` definido. Caso o ID esteja ausente,
     * assume-se que o banco de dados será responsável por gerar esse valor automaticamente (via auto incremento).
     * Nesse caso, o método delega a inserção para o método `createWithoutId`, que trata a criação sem a necessidade de um ID fornecido.
     *
     * Se o `idFuncionario` estiver definido (como no caso de importação de dados com IDs já atribuídos ou casos específicos de manipulação de dados),
     * a inserção será realizada manualmente com o ID fornecido, utilizando o método `createWithId`.
     * Esse comportamento permite flexibilidade no processo de inserção, considerando cenários onde o ID precisa ser controlado pelo usuário ou pelo sistema.
     *
     * A responsabilidade principal deste método é decidir qual estratégia de inserção utilizar com base na presença do ID do funcionário,
     * garantindo que o objeto `Funcionario` retornado esteja devidamente atualizado com os dados persistidos no banco de dados.
     * Além disso, o método assegura que, em ambos os cenários, o objeto retornado será o mais atualizado possível após a operação de inserção.
     *
     * @param Funcionario $funcionario Objeto `Funcionario` contendo os dados a serem inseridos no banco de dados.
     * @return Funcionario|false Retorna o objeto `Funcionario` com os dados atualizados em caso de sucesso, ou `false` caso a inserção falhe.
     * 
     * Fluxo do método:
     * 1. O ID do `Funcionario` é recuperado.
     * 2. Se o ID não estiver definido, a inserção será feita sem ID, delegando ao banco de dados a geração do mesmo.
     * 3. Se o ID estiver definido, a inserção será feita com o ID fornecido, garantindo controle total sobre a chave primária.
     * 4. Retorna o objeto `Funcionario` atualizado com as informações persistidas ou `false` em caso de erro.
     */
    public function create(Funcionario $funcionario): Funcionario|false
    {
        // Recupera o ID do objeto Funcionario
        $idFuncionario = $funcionario->getIdFuncionario();

        // Caso o ID não esteja definido, realiza a inserção sem ID, permitindo que o banco gere automaticamente
        if (isset($idFuncionario)) {
            return $this->createWithoutId(funcionario: $funcionario);
        }

        // Caso o ID esteja definido, realiza a inserção manual incluindo o ID fornecido
        return $this->createWithId(funcionario: $funcionario);
    }



    /**
     * Método responsável por inserir um novo funcionário no banco de dados sem especificar um ID.
     *
     * Este método é utilizado quando o objeto `Funcionario` não possui um `idFuncionario` definido, ou seja,
     * o ID será gerado automaticamente pelo banco de dados durante a inserção (usando o recurso de auto incremento).
     *
     * A consulta SQL é construída para inserir os dados do funcionário, incluindo o nome, e-mail, senha,
     * a informação sobre o recebimento de vale-transporte, e o ID do cargo associado. A instrução SQL não inclui
     * o campo `idFuncionario`, pois o banco de dados é responsável por atribuir esse valor automaticamente.
     *
     * Após a execução da query, o método utiliza o método `lastInsertId()` da conexão PDO para obter o ID gerado
     * pelo banco de dados. Esse ID é então atribuído ao objeto `Funcionario` por meio do método `setIdFuncionario`.
     *
     * O objeto `Funcionario` retornado estará atualizado, refletindo o estado da entidade com o ID agora atribuído.
     *
     * A principal responsabilidade deste método é garantir que a inserção seja feita de forma segura e eficiente,
     * utilizando placeholders na consulta SQL para evitar vulnerabilidades como SQL Injection.
     *
     * @param Funcionario $funcionario Objeto `Funcionario` contendo os dados a serem inseridos no banco de dados.
     * @return Funcionario Retorna o objeto `Funcionario` atualizado com o ID gerado pelo banco de dados.
     *
     * Fluxo do método:
     * 1. A consulta SQL é definida para inserir os dados do funcionário, sem o campo `idFuncionario`.
     * 2. A query é preparada usando PDO, garantindo a execução segura da instrução SQL.
     * 3. Os valores dos campos do funcionário são associados aos placeholders na query.
     * 4. A query é executada, realizando a inserção no banco de dados.
     * 5. O ID gerado automaticamente pelo banco de dados é recuperado usando `lastInsertId()`.
     * 6. O objeto `Funcionario` é atualizado com o ID gerado e retornado.
     */
    private function createWithoutId(Funcionario $funcionario): Funcionario
    {
        // Define a consulta SQL para inserção de dados na tabela Funcionario
        // Utiliza placeholders nomeados (ex: :email) que serão substituídos por valores reais depois
        $query = 'INSERT INTO Funcionario (
                            nomeFuncionario,
                            email,
                            senha,
                            recebeValeTransporte,
                            Cargo_idCargo
                        ) VALUES ( 
                            :nomeFuncionario,
                            :email,
                            :senha,
                            :recebeValeTransporte,
                            :idCargo )';

        // Prepara a query para execução segura usando PDO (evita SQL Injection)
        $statement = Database::getConnection()->prepare($query);

        // Associa o valor do nome do funcionário ao placeholder :nomeFuncionario
        // O terceiro parâmetro define o tipo de dado como string (PDO::PARAM_STR)
        $statement->bindValue(
            param: ':nomeFuncionario',
            value: $funcionario->getNomeFuncionario(),
            type: PDO::PARAM_STR
        );

        // Associa o e-mail do funcionário ao placeholder :email
        $statement->bindValue(
            param: ':email',
            value: $funcionario->getEmail(),
            type: PDO::PARAM_STR
        );

        // Associa a senha ao placeholder :senha
        $statement->bindValue(
            param: ':senha',
            value: $funcionario->getSenha(),
            type: PDO::PARAM_STR
        );

        // Associa a flag booleana de recebimento de vale-transporte
        // Aqui usamos PDO::PARAM_INT, (0 ou 1) para MySQL
        $statement->bindValue(
            param: ':recebeValeTransporte',
            value: $funcionario->getRecebeValeTransporte(),
            type: PDO::PARAM_INT
        );

        // Associa o ID do cargo ao placeholder :idCargo
        $statement->bindValue(
            param: ':idCargo',
            value: $funcionario->getCargo()->getIdCargo(),
            type: PDO::PARAM_INT
        );

        // Executa a query no banco de dados
        // Os valores associados aos placeholders serão inseridos na tabela
        $statement->execute();

        // Após a execução, obtemos o ID gerado automaticamente (auto_increment)
        // Esse ID é então atribuído ao objeto Funcionario
        $funcionario->setIdFuncionario((int) Database::getConnection()->lastInsertId());

        // Retorna o objeto atualizado, agora com o ID preenchido
        return $funcionario;
    }


    /**
     * Método responsável por inserir um novo funcionário no banco de dados com um ID previamente definido.
     *
     * Este método é utilizado quando o objeto `Funcionario` já possui um `idFuncionario` definido. Isso pode ocorrer,
     * por exemplo, em processos de importação de dados legados ou quando se deseja controlar manualmente os valores de ID,
     * em vez de deixar o banco de dados gerar automaticamente.
     *
     * A consulta SQL realiza a inserção de todos os campos necessários para o cadastro do funcionário, incluindo o
     * campo `idFuncionario` que já foi atribuído ao objeto `Funcionario`. Como o ID foi fornecido manualmente,
     * não é necessário recuperar o ID após a execução da query (diferente do método `createWithoutId`).
     *
     * A execução da consulta insere os dados no banco de dados e, após o sucesso da operação, o próprio objeto
     * `Funcionario` é retornado, sem a necessidade de qualquer atualização, pois o ID já está presente.
     *
     * O método utiliza placeholders para garantir a execução segura da consulta SQL, evitando vulnerabilidades como
     * SQL Injection.
     *
     * @param Funcionario $funcionario Objeto `Funcionario` contendo o ID e os dados a serem inseridos no banco de dados.
     * @return Funcionario Retorna o objeto `Funcionario` com os dados inseridos no banco de dados.
     *
     * Fluxo do método:
     * 1. A consulta SQL é definida para inserir os dados do funcionário, incluindo o ID manualmente atribuído.
     * 2. A query é preparada para execução segura, utilizando PDO e placeholders.
     * 3. Os valores dos campos do funcionário são associados aos placeholders na consulta SQL.
     * 4. A consulta é executada, realizando a inserção no banco de dados.
     * 5. O objeto `Funcionario` é retornado sem modificação, pois o ID já foi atribuído.
     */
    private function createWithId(Funcionario $funcionario): Funcionario
    {
        // Define a consulta SQL para inserir os dados do funcionário, incluindo o ID
        // Os parâmetros nomeados (placeholders) serão preenchidos posteriormente com valores reais
        $query = 'INSERT INTO Funcionario (
            idFuncionario,
            nomeFuncionario,
            email,
            senha,
            recebeValeTransporte,
            Cargo_idCargo
        ) VALUES (
            :idFuncionario,
            :nomeFuncionario,
            :email,
            :senha,
            :recebeValeTransporte,
            :idCargo )';

        // Prepara a query SQL para execução segura usando PDO
        $statement = Database::getConnection()->prepare(query: $query);

        // Associa o ID fornecido manualmente
        $statement->bindValue(
            param: ':idFuncionario',
            value: $funcionario->getIdFuncionario(),
            type: PDO::PARAM_INT
        );

        // Associa o nome do funcionário
        $statement->bindValue(
            param: ':nomeFuncionario',
            value: $funcionario->getNomeFuncionario(),
            type: PDO::PARAM_STR
        );

        // Associa o e-mail do funcionário
        $statement->bindValue(
            param: ':email',
            value: $funcionario->getEmail(),
            type: PDO::PARAM_STR
        );

        // Associa a senha (já deve estar criptografada)
        $statement->bindValue(
            param: ':senha',
            value: $funcionario->getSenha(),
            type: PDO::PARAM_STR
        );

        // Associa o valor do vale-transporte (0 ou 1)
        // Aqui é tratado como inteiro (PDO::PARAM_INT)
        $statement->bindValue(
            param: ':recebeValeTransporte',
            value: $funcionario->getRecebeValeTransporte(),
            type: PDO::PARAM_INT
        );

        // Associa o ID do cargo do funcionário
        $statement->bindValue(
            param: ':idCargo',
            value: $funcionario->getCargo()->getIdCargo(),
            type: PDO::PARAM_INT
        );

        // Executa a instrução no banco de dados
        $statement->execute();

        // Como o ID foi definido manualmente, não há necessidade de buscar o lastInsertId()
        return $funcionario;
    }





    /**
     * Método responsável por recuperar todos os funcionários cadastrados no banco de dados, juntamente com suas informações de cargo.
     *
     * Esse método realiza uma consulta no banco de dados utilizando o comando SQL `JOIN` para combinar os dados das tabelas `funcionario` e `cargo`.
     * A consulta traz informações tanto dos funcionários quanto dos cargos, incluindo o nome e o ID de ambos.
     * A consulta também organiza os resultados de forma crescente pelo nome do funcionário.
     *
     * Para cada linha retornada pelo banco de dados, um novo objeto `Funcionario` é instanciado, e os dados do funcionário (como ID, nome, email e vale-transporte)
     * são preenchidos. Além disso, os dados do cargo (ID e nome) são associados ao objeto `Funcionario` por meio do método `getCargo()`.
     *
     * O método retorna um array de objetos `Funcionario`, com cada objeto contendo as informações completas sobre o funcionário e seu cargo associado.
     *
     * @return Funcionario[] Array de objetos `Funcionario`, com todos os funcionários cadastrados e seus cargos, ordenados pelo nome do funcionário.
     *
     * Fluxo do método:
     * 1. A consulta SQL é definida para realizar o `JOIN` entre as tabelas `funcionario` e `cargo`, utilizando o campo `Cargo_idCargo`.
     * 2. A consulta é executada diretamente, retornando um objeto `PDOStatement`.
     * 3. O resultado da consulta é percorrido linha por linha.
     * 4. Para cada linha, um objeto `Funcionario` é criado e preenchido com os dados do funcionário e do cargo.
     * 5. O objeto `Funcionario` completo é adicionado a um array de resultados.
     * 6. O array de objetos `Funcionario` é retornado ao final.
     */
    public function readAll(): array
    {
        // Define a consulta SQL que busca todos os funcionários e seus cargos
        // Faz o JOIN entre as tabelas funcionario e cargo, ligando pelo campo Cargo_idCargo
        $query = '
        SELECT
            idFuncionario,
            nomeFuncionario,
            email,
            recebeValeTransporte,
            idCargo,
            nomeCargo
        FROM funcionario
        JOIN cargo ON Cargo_idCargo = idCargo
        ORDER BY nomeFuncionario ASC
    ';

        // Executa a consulta diretamente (sem parâmetros) e retorna um objeto PDOStatement
        $statement = Database::getConnection()->query(query: $query);

        // Array que armazenará os objetos Funcionario construídos a partir dos dados do banco
        $resultados = [];

        // Percorre cada linha do resultado da consulta
        // Cada linha é retornada como um objeto genérico (stdClass)
        while ($stdLinha = $statement->fetch(mode: PDO::FETCH_OBJ)) {

            // Cria um novo objeto Funcionario e preenche os dados vindos do banco
            $funcionario = (new Funcionario())
                ->setIdFuncionario(idFuncionario: $stdLinha->idFuncionario)                 // ID do funcionário
                ->setNomeFuncionario(nomeFuncionario: $stdLinha->nomeFuncionario)           // Nome
                ->setEmail(email: $stdLinha->email)                                         // Email
                ->setRecebeValeTransporte(recebeValeTransporte: (int) $stdLinha->recebeValeTransporte); // Vale-transporte (0 ou 1)

            // Associa os dados do cargo ao objeto Funcionario, utilizando o método getCargo()
            $funcionario->getCargo()
                ->setIdCargo(idCargo: $stdLinha->idCargo)           // ID do cargo
                ->setNomeCargo(nomeCargo: $stdLinha->nomeCargo);    // Nome do cargo

            // Adiciona o objeto completo ao array de resultados
            $resultados[] = $funcionario;
        }

        // Retorna o array com todos os funcionários encontrados
        return $resultados;
    }




    public function readByPage(int $page, int $limit): array
    {


        $resultados = [];

        return $resultados;
    }


    /**
     * Método responsável por buscar um cargo específico no banco de dados pelo seu ID de funcionário.
     *
     * O método `readById` busca os dados de um funcionário com base no `idFuncionario` fornecido. 
     * A consulta SQL executada seleciona as colunas `idFuncionario`, `nomeFuncionario`, `email`, `recebeValeTransporte`, 
     * `idCargo` e `nomeCargo` da tabela `funcionario` e faz um `JOIN` com a tabela `cargo` para trazer também 
     * os dados do cargo associado. A consulta filtra o funcionário com o ID fornecido e retorna as informações do 
     * funcionário e seu cargo correspondente.
     *
     * A consulta executada é preparada com o uso de parâmetros nomeados para proteger contra SQL injection.
     * Se o funcionário for encontrado, o método retorna um objeto `Funcionario` preenchido com as informações
     * recuperadas, incluindo os dados do cargo. Caso contrário, retorna um array com um objeto `Funcionario` vazio.
     *
     * @param int $idFuncionario ID do funcionário que se deseja buscar no banco de dados.
     * @return Funcionario[] Array com um único objeto `Funcionario` contendo os dados do funcionário e seu cargo,
     *         ou um objeto vazio caso o funcionário não seja encontrado.
     *
     * Fluxo do método:
     * 1. A consulta SQL é definida com um `JOIN` entre as tabelas `funcionario` e `cargo`, filtrando pelo `idFuncionario`.
     * 2. A consulta é preparada utilizando parâmetros nomeados para prevenir SQL injection.
     * 3. O parâmetro `idFuncionario` é vinculado à consulta.
     * 4. A consulta é executada e o resultado é recuperado como um objeto genérico.
     * 5. Um novo objeto `Funcionario` é instanciado e preenchido com os dados recuperados.
     * 6. O método retorna um array com o objeto `Funcionario` preenchido.
     */
    public function readById(int $idFuncionario): array
    {
        // Define a query SQL com JOIN entre as tabelas 'funcionario' e 'cargo'
        // A consulta seleciona apenas o funcionário com o ID fornecido
        $query = '
        SELECT
            idFuncionario,
            nomeFuncionario,
            email,
            recebeValeTransporte,
            idCargo,
            nomeCargo
        FROM funcionario 
        JOIN cargo ON Cargo_idCargo = idCargo
        WHERE idFuncionario = :idFuncionario
        ORDER BY nomeFuncionario ASC
    ';

        // Prepara a instrução SQL, protegendo contra SQL Injection
        $statement = Database::getConnection()->prepare(query: $query);

        $statement->bindValue(
            param: ':idFuncionario',
            value: $idFuncionario,
            type: PDO::PARAM_INT
        );
        // Busca a única linha esperada da consulta como um objeto genérico (stdClass)
        $statement->execute();

        // Instancia um novo objeto Funcionario que será preenchido com os dados do banco
        $funcionario = new Funcionario();

        // Busca a única linha esperada da consulta como um objeto genérico (stdClass)
        $linha = $statement->fetch(mode: PDO::FETCH_OBJ);

        if (!$linha) {
            return []; // Retorna array vazio caso não encontre nenhum funcionário com esse idFuncionario
        }
        // Preenche os dados básicos do funcionário no objeto Funcionario
        $funcionario
            ->setIdFuncionario(idFuncionario: $linha->idFuncionario)                 // ID do funcionário
            ->setNomeFuncionario(nomeFuncionario: $linha->nomeFuncionario)           // Nome do funcionário
            ->setEmail(email: $linha->email)                                         // E-mail
            ->setRecebeValeTransporte(recebeValeTransporte: (int) $linha->recebeValeTransporte); // 0 ou 1 para vale-transporte

        // Acessa o objeto Cargo dentro do Funcionario e preenche os dados do cargo
        $funcionario
            ->getCargo()
            ->setIdCargo(idCargo: $linha->idCargo)            // ID do cargo associado
            ->setNomeCargo(nomeCargo: $linha->nomeCargo);     // Nome do cargo

        // Retorna o objeto Funcionario completamente preenchido
        return [$funcionario];
    }



    /**
     * Método responsável por buscar um funcionário no banco de dados com base no e-mail fornecido.
     * Retorna um array contendo um único objeto `Funcionario`, preenchido com os dados encontrados,
     * ou um array vazio caso nenhum funcionário seja encontrado com o e-mail fornecido.
     *
     * O método `readByEmail` executa uma consulta SQL que seleciona os dados do funcionário e seu cargo,
     * realizando um `JOIN` entre as tabelas `funcionario` e `cargo`, onde o e-mail do funcionário é o filtro.
     * A consulta é limitada a um único resultado, uma vez que o e-mail deve ser único.
     *
     * A consulta é preparada para prevenir SQL Injection, utilizando a vinculação de parâmetros.
     *
     * @param string $email E-mail do funcionário que se deseja buscar no banco de dados.
     * @return array Retorna um array contendo um único objeto `Funcionario` com os dados do funcionário encontrado
     *         ou um array vazio caso não seja encontrado nenhum funcionário com o e-mail fornecido.
     *
     * Fluxo do método:
     * 1. A consulta SQL é definida, realizando um `JOIN` entre as tabelas `funcionario` e `cargo`, filtrando pelo e-mail.
     * 2. A consulta é preparada utilizando parâmetros nomeados para evitar SQL Injection.
     * 3. O valor do e-mail é vinculado ao parâmetro da consulta.
     * 4. A consulta é executada e o resultado é recuperado como um objeto genérico.
     * 5. Se o funcionário não for encontrado, retorna um array vazio.
     * 6. Se o funcionário for encontrado, um objeto `Funcionario` é instanciado e preenchido com os dados retornados.
     * 7. O método retorna o objeto `Funcionario` preenchido em um array.
     */
    public function readByEmail(string $email): array
    {
        // Inicializa uma variável para armazenar a linha retornada
        $linha = [];

        // Consulta SQL que busca os dados do funcionário e do cargo com base no e-mail
        $query = 'SELECT
                idFuncionario,
                nomeFuncionario,
                email,
                recebeValeTransporte,
                idCargo,
                nomeCargo
              FROM funcionario
              JOIN cargo ON Cargo_idCargo = idCargo
              WHERE email = :email
              LIMIT 1'; // Limita a 1 resultado, já que o e-mail deve ser único

        // Prepara a consulta SQL para evitar SQL Injection
        $statement = Database::getConnection()->prepare($query);

        // Faz o binding do valor do e-mail na query
        $statement->bindValue(
            param: ':email',
            value: $email,
            type: PDO::PARAM_STR
        );

        // Executa a query no banco
        $statement->execute();

        // Recupera uma única linha do resultado no formato de objeto genérico (stdClass)
        $linha = $statement->fetch(mode: PDO::FETCH_OBJ);

        // Verifica se algum resultado foi retornado
        if (!$linha) {
            return []; // Retorna array vazio caso não encontre nenhum funcionário com esse e-mail
        }

        // Cria uma nova instância de Funcionario
        $funcionario = new Funcionario();

        // Preenche os dados básicos do funcionário usando os métodos setters
        $funcionario
            ->setIdFuncionario(idFuncionario: $linha->idFuncionario)                    // Define o ID do funcionário
            ->setNomeFuncionario(nomeFuncionario: $linha->nomeFuncionario)              // Define o nome
            ->setEmail(email: $linha->email)                                            // Define o e-mail
            ->setRecebeValeTransporte(recebeValeTransporte: (int) $linha->recebeValeTransporte); // Define se recebe VT (0 ou 1)

        // Acessa o objeto Cargo dentro do Funcionario e preenche os dados do cargo
        $funcionario
            ->getCargo()
            ->setIdCargo(idCargo: $linha->idCargo)            // Define o ID do cargo
            ->setNomeCargo(nomeCargo: $linha->nomeCargo);     // Define o nome do cargo

        // Retorna o funcionário em um array (padrão adotado mesmo para único resultado)
        return [$funcionario];
    }



    /**
     * Atualiza os dados de um funcionário no banco de dados.
     *
     * O nome do método `update` foi escolhido para indicar que ele realiza uma modificação (alteração)
     * nos dados de um funcionário já existente. Em sistemas de gerenciamento de dados, "update" é um termo
     * comum para indicar uma operação de atualização de registros. O método altera o nome, e-mail, 
     * status de vale-transporte e o cargo de um funcionário, identificando-o pelo seu ID.
     *
     * A consulta SQL é preparada para atualizar os campos `nomeFuncionario`, `email`, `recebeValeTransporte`
     * e `Cargo_idCargo` na tabela `funcionario`, utilizando o parâmetro `idFuncionario` para localizar 
     * o registro específico a ser alterado.
     *
     * A execução da consulta utiliza parâmetros nomeados, garantindo maior segurança e evitando 
     * problemas como SQL injection. O método retorna `true` caso o funcionário tenha sido atualizado com 
     * sucesso (ou seja, caso pelo menos uma linha tenha sido afetada), e `false` caso contrário.
     *
     * @param Funcionario $funcionario Objeto contendo as informações do funcionário a ser atualizado.
     * @return bool Retorna `true` se o funcionário foi atualizado com sucesso, `false` caso contrário.
     *
     * Fluxo do método:
     * 1. A consulta SQL de atualização é definida, alterando os campos necessários (nome, e-mail, etc.) 
     *    com base no `idFuncionario`.
     * 2. A consulta é preparada para prevenir SQL injection utilizando parâmetros nomeados.
     * 3. Os valores do funcionário são vinculados à consulta, utilizando o método `bindValue`.
     * 4. A consulta é executada.
     * 5. O método verifica se a atualização foi bem-sucedida, checando se alguma linha foi afetada.
     * 6. Se a linha foi alterada, o método retorna `true`. Caso contrário, retorna `false`.
     */
    public function update(Funcionario $funcionario): bool
    {
        // Consulta SQL de atualização com parâmetros nomeados (placeholders)
        $query = 'UPDATE Funcionario
                  SET 
                    nomeFuncionario = :nomeFuncionario,     
                    email = :email,
                    recebeValeTransporte = :recebeValeTransporte,
                    Cargo_idCargo = :idCargo
                  WHERE 
                    idFuncionario = :idFuncionario';

        // Prepara a query no banco para evitar SQL Injection
        $statement = Database::getConnection()->prepare($query);

        // Faz o binding de cada valor com seu respectivo tipo
        $statement->bindValue(
            param: ':nomeFuncionario',
            value: $funcionario->getNomeFuncionario(),
            type: PDO::PARAM_STR
        );

        $statement->bindValue(
            param: ':email',
            value: $funcionario->getEmail(),
            type: PDO::PARAM_STR
        );

        $statement->bindValue(
            param: ':recebeValeTransporte',
            value: $funcionario->getRecebeValeTransporte(),
            type: PDO::PARAM_INT
        );

        $statement->bindValue(
            param: ':idCargo',
            value: $funcionario->getCargo()->getIdCargo(),
            type: PDO::PARAM_INT
        );

        $statement->bindValue(
            param: ':idFuncionario',
            value: $funcionario->getIdFuncionario(),
            type: PDO::PARAM_INT
        );

        // Executa a instrução preparada
        $statement->execute();

        // Verifica se alguma linha foi afetada (ou seja, dados realmente foram alterados)
        if ($statement->rowCount() > 0) {
            // Retorna o próprio objeto como confirmação da atualização
            return true;
        }

        // Caso nenhuma linha tenha sido afetada (nada mudou ou ID inválido), retorna false
        return false;
    }





    /**
     * Remove um cargo do banco de dados.
     *
     * O nome do método `delete` foi escolhido por refletir a ação de "deletar" ou "remover" dados 
     * existentes. O verbo "delete" é amplamente utilizado em sistemas de gerenciamento de dados 
     * para indicar a exclusão de registros. No contexto de um banco de dados, "delete" é uma operação 
     * que apaga um registro, e esse método especificamente deleta um cargo, identificado por seu ID.
     *
     * A query SQL é preparada para excluir o registro correspondente ao `idCargo` na tabela `cargo`.
     * O método retorna `true` caso o cargo tenha sido removido com sucesso (ou seja, caso pelo menos 
     * uma linha tenha sido afetada), e `false` caso contrário, o que indicaria que o cargo não foi encontrado 
     * ou não pôde ser removido.
     *
     * @param Cargo $cargo Objeto contendo as informações do cargo a ser removido
     * @return bool Retorna `true` se o cargo foi removido com sucesso, `false` caso contrário
     */

    public function delete(int $idFuncionario): bool
    {
        // Comando SQL com placeholder nomeado para segurança contra SQL Injection
        $query = 'DELETE FROM 
              Funcionario 
              WHERE 
              idFuncionario = :idFuncionario';

        // Prepara a query para execução
        $statement = Database::getConnection()->prepare($query);

        // Define o valor do parâmetro com seu tipo (inteiro)
        $statement->bindValue(
            param: ':idFuncionario',
            value: $idFuncionario,
            type: PDO::PARAM_INT
        );

        // Executa o comando DELETE no banco de dados
        $statement->execute();

        // Verifica se alguma linha foi realmente deletada
        return $statement->rowCount() > 0;
    }


}
