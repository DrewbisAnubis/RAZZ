import subprocess
from language import Language

class PythonLanguage(Language):
    name = "Python"
    file_extensions = [".py"]

    def run(self, file_path):
        result = subprocess.run(
            ["python", file_path],
            capture_output=True,
            text=True
        )
        return result.stdout, result.stderr
    def check_errors(self, file_path):
        return []



