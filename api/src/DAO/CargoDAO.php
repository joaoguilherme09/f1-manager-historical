<?php

require_once "api/src/models/Cargo.php";
require_once "api/src/db/Database.php";
require_once "api/src/utils/Logger.php";

/**
 * Classe [CargoDAO]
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

class CargoDAO
{
    /**
     * Método responsável por inserir um novo cargo no banco de dados, com ou sem ID previamente definido.
     *
     * @param Cargo $cargo Objeto `Cargo` contendo os dados a serem inseridos no banco de dados.
     * @return Cargo Retorna o objeto `Cargo` com os dados atualizados em caso de sucesso.
     */
    public function create(Cargo $cargo): Cargo
    {
        $idCargo = $cargo->getIdCargo();
        if (isset($idCargo)) {
            return $this->createWithId(cargo: $cargo);
        } else {
            return $this->createWithoutId(cargo: $cargo);
        }
    }

    /**
     * Método responsável por inserir um novo cargo no banco de dados sem especificar um ID.
     *
     * @param Cargo $cargo Objeto `Cargo` contendo os dados a serem inseridos no banco de dados.
     * @return Cargo Retorna o objeto `Cargo` atualizado com o ID gerado.
     */
    private function createWithoutId(Cargo $cargo): Cargo
    {
        $query = 'INSERT INTO cargo (nomeCargo) VALUES (:nomeCargo)';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':nomeCargo', $cargo->getNomeCargo(), PDO::PARAM_STR);
        $statement->execute();
        $cargo->setIdCargo(idCargo: (int) Database::getConnection()->lastInsertId());
        return $cargo;
    }

    /**
     * Método responsável por inserir um novo cargo no banco de dados com um ID previamente definido.
     *
     * @param Cargo $cargo Objeto `Cargo` contendo o ID e o nome a serem inseridos no banco de dados.
     * @return Cargo Retorna o objeto `Cargo` que foi inserido no banco de dados, já com o ID e nome definidos.
     */
    private function createWithId(Cargo $cargo): Cargo
    {
        $query = 'INSERT INTO cargo (idCargo, nomeCargo) VALUES (:idCargo, :nomeCargo)';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':idCargo', $cargo->getIdCargo(), PDO::PARAM_INT);
        $statement->bindValue(':nomeCargo', $cargo->getNomeCargo(), PDO::PARAM_STR);
        $statement->execute();
        return $cargo;
    }

    /**
     * Remove um cargo do banco de dados.
     *
     * @param int $idCargo ID do cargo a ser removido
     * @return bool Retorna `true` se o cargo foi removido com sucesso, `false` caso contrário
     */
    public function delete(int $idCargo): bool
    {
        $query = 'DELETE FROM cargo WHERE idCargo = :idCargo';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':idCargo', $idCargo, PDO::PARAM_INT);
        $statement->execute();
        return $statement->rowCount() > 0;
    }

    /**
     * Recupera todos os cargos do banco de dados, ordenados por nome.
     *
     * @return array Array de objetos `Cargo` contendo todos os cargos, ordenados por nome.
     */
    public function readAll(): array
    {
        $resultados = [];
        $query = 'SELECT idCargo, nomeCargo FROM cargo ORDER BY nomeCargo ASC';
        $statement = Database::getConnection()->query(query: $query);
        while ($linha = $statement->fetch(mode: PDO::FETCH_OBJ)) {
            $cargo = (new Cargo())
                ->setIdCargo(idCargo: $linha->idCargo)
                ->setNomeCargo(nomeCargo: $linha->nomeCargo);
            $resultados[] = $cargo;
        }
        return $resultados;
    }

    /**
     * Busca um cargo pelo nome.
     *
     * @param string $nomeCargo Nome do cargo a ser buscado.
     * @return Cargo|null Retorna um objeto `Cargo` com os dados do cargo encontrado, ou `null` caso não seja encontrado.
     */
    public function readByName(string $nomeCargo): Cargo|null
    {
        $query = 'SELECT idCargo, nomeCargo FROM cargo WHERE nomeCargo = :nome';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':nome', $nomeCargo, PDO::PARAM_STR);
        $statement->execute();
        $objStdCargo = $statement->fetch(mode: PDO::FETCH_OBJ);
        if (!$objStdCargo) {
            return null;
        }
        return (new Cargo())
            ->setIdCargo(idCargo: $objStdCargo->idCargo)
            ->setNomeCargo(nomeCargo: $objStdCargo->nomeCargo);
    }

    /**
     * Recupera uma lista paginada de cargos do banco de dados.
     *
     * @param int $page Número da página atual (a partir de 1)
     * @param int $limit Quantidade de registros por página
     * @return array Array de objetos Cargo encontrados
     */
    public function readByPage(int $page, int $limit): array
    {
        $offset = ($page - 1) * $limit;
        $query = 'SELECT idCargo, nomeCargo FROM cargo ORDER BY nomeCargo ASC LIMIT :limit OFFSET :offset;';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
        $statement->execute();
        $resultados = [];
        while ($stdLinha = $statement->fetch(mode: PDO::FETCH_OBJ)) {
            $cargo = (new Cargo())
                ->setIdCargo(idCargo: $stdLinha->idCargo)
                ->setNomeCargo(nomeCargo: $stdLinha->nomeCargo);
            $resultados[] = $cargo;
        }
        return $resultados;
    }

    /**
     * Método responsável por buscar um cargo específico no banco de dados pelo seu ID.
     *
     * @param int $idCargo ID do cargo que se deseja buscar no banco de dados.
     * @return array Array contendo um objeto `Cargo` com os dados do cargo encontrado ou um array vazio caso não seja encontrado.
     */
    public function readById(int $idCargo): array
    {
        $resultados = [];
        $query = 'SELECT idCargo, nomeCargo FROM cargo WHERE idCargo = :idCargo;';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':idCargo', $idCargo, PDO::PARAM_INT);
        $statement->execute();
        $linha = $statement->fetch(mode: PDO::FETCH_OBJ);
        if (!$linha) {
            return [];
        } else {
            $cargo = (new Cargo())
                ->setIdCargo(idCargo: $linha->idCargo)
                ->setNomeCargo(nomeCargo: $linha->nomeCargo);
            return [$cargo];
        }
    }

    /**
     * Atualiza os dados de um cargo existente no banco de dados.
     *
     * @param Cargo $cargo Objeto contendo as informações do cargo a ser atualizado
     * @return bool Retorna `true` se o cargo foi atualizado com sucesso, `false` caso contrário
     */
    public function update(Cargo $cargo): bool
    {
        $query = 'UPDATE cargo SET nomeCargo = :nomeCargo WHERE idCargo = :idCargo';
        $statement = Database::getConnection()->prepare(query: $query);
        $statement->bindValue(':nomeCargo', $cargo->getNomeCargo(), PDO::PARAM_STR);
        $statement->bindValue(':idCargo', $cargo->getIdCargo(), PDO::PARAM_INT);
        $statement->execute();
        return $statement->rowCount() > 0;
    }
}