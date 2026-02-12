from .language_manager import LanguageManager
from .python_language import PythonLanguage

def main():
    manager = LanguageManager()
    manager.register_language(PythonLanguage())

    file_to_run = "test.py"

    language = manager.get_language_for_file(file_to_run)
    stdout, stderr = language.run(file_to_run)

    print("stdout: ")
    print(stdout)

    print("stderr: ")
    print(stderr)

if __name__ == "__main__":
    main()